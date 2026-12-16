//! Capture-worker side of `clipboard_dedupe`: what is read, and what leaves.
use super::*;
use oink_clipboard::model::{
    ContentItem, ContentSize, ItemId, Medium, NativeFormat, OfferId, Representation, RepresentationData,
    RepresentationId, StandardFormat,
};
use oink_foundation::clipboard::{ClipPlatform, ClipSnapshot, Sensitivity};
use oink_foundation::content::ClipId as FoundationClipId;
use std::io;

/// A Mac clipboard of named byte representations that records every read.
struct Board {
    inventory: Inventory,
    bytes: Vec<Vec<u8>>,
    reads: Mutex<Vec<String>>,
    files: Option<Arc<dyn oink_clipboard::content::namespace::Namespace>>,
}
struct Utf8;
impl content::Translator for Utf8 {
    fn standard(&self, rep: &Representation, bytes: &[u8]) -> io::Result<Vec<oink_clipboard::ClipData>> {
        Ok(match rep.standard {
            Some(StandardFormat::Text) => vec![oink_clipboard::ClipData::Text(
                String::from_utf8(bytes.to_vec()).map_err(io::Error::other)?,
            )],
            _ => vec![],
        })
    }
}
impl Provider for Board {
    fn inventory(&self) -> Inventory {
        let mut inventory = self.inventory.clone();
        if let Some(files) = &self.files {
            inventory.roots = files.roots();
        }
        inventory
    }
    fn open(&self, id: RepresentationId) -> io::Result<oink_clipboard::FileReader> {
        let rep = self
            .inventory
            .items
            .iter()
            .flat_map(|item| &item.representations)
            .find(|rep| rep.id == id)
            .unwrap();
        let NativeFormat::Mac(name) = &rep.format else {
            unreachable!()
        };
        self.reads.lock().unwrap().push(name.clone());
        Ok(Box::new(io::Cursor::new(self.bytes[id.0 as usize - 1].clone())))
    }
    fn translator(&self) -> Arc<dyn content::Translator> {
        Arc::new(Utf8)
    }
    fn namespace(&self) -> Option<Arc<dyn oink_clipboard::content::namespace::Namespace>> {
        self.files.clone()
    }
}
fn board(reps: &[(&str, Option<StandardFormat>, &[u8])]) -> Arc<Board> {
    let representations = reps
        .iter()
        .enumerate()
        .map(|(index, (name, standard, _))| Representation {
            id: RepresentationId(index as u32 + 1),
            format: NativeFormat::Mac((*name).into()),
            medium: Medium::Bytes,
            aspect: 1,
            index: -1,
            standard: *standard,
            data: RepresentationData::Reader {
                size: ContentSize::Unknown,
            },
        })
        .collect();
    Arc::new(Board {
        inventory: Inventory {
            id: OfferId {
                clip: FoundationClipId {
                    origin: DeviceId([0; 32]),
                    seq: 1,
                },
                generation: 1,
            },
            platform: ClipPlatform::Mac,
            items: vec![ContentItem {
                id: ItemId(0),
                file: None,
                virtual_files: false,
                representations,
            }],
            roots: vec![],
        },
        bytes: reps.iter().map(|(_, _, bytes)| bytes.to_vec()).collect(),
        reads: Mutex::default(),
        files: None,
    })
}
fn captured(board: Arc<Board>) -> Result<oink_clipboard::CapturedClipboard, oink_clipboard::ClipboardError> {
    Ok(oink_clipboard::CapturedClipboard {
        snapshot: ClipSnapshot {
            items: vec![],
            sensitivity: Sensitivity::Normal,
            change_count: 1,
        },
        content: Some(board),
    })
}
fn clip(origin: u8) -> OfferId {
    OfferId {
        clip: FoundationClipId {
            origin: DeviceId([origin; 32]),
            seq: 7,
        },
        generation: 7,
    }
}
const TEXT: &str = "public.utf8-plain-text";
fn formats(captured: &oink_clipboard::CapturedClipboard) -> Vec<NativeFormat> {
    captured
        .content
        .as_ref()
        .unwrap()
        .inventory()
        .items
        .iter()
        .flat_map(|item| &item.representations)
        .map(|rep| rep.format.clone())
        .collect()
}

#[test]
fn known_marker_reads_only_the_marker_and_never_leaves_the_device() {
    let marker = oink_clipboard::dedupe::marker(clip(2)).unwrap();
    let source = board(&[
        (TEXT, Some(StandardFormat::Text), b"rewritten"),
        (oink_clipboard::dedupe::MARKER_MAC, None, &marker),
    ]);
    let mut result = captured(source.clone());
    let identity = captured_identity(&mut result, &[clip(2).clip], true).unwrap();
    assert_eq!(identity.marker, Some(clip(2).clip));
    assert!(identity.fingerprint.is_none(), "a known clip is not compared");
    assert_eq!(*source.reads.lock().unwrap(), [oink_clipboard::dedupe::MARKER_MAC]);
    assert_eq!(
        formats(result.as_ref().unwrap()),
        [NativeFormat::Mac(TEXT.into())],
        "the marker is not in the announced inventory"
    );
}

#[test]
fn unknown_marker_is_no_marker_and_content_is_fingerprinted() {
    let marker = oink_clipboard::dedupe::marker(clip(3)).unwrap();
    let source = board(&[
        (TEXT, Some(StandardFormat::Text), b"fresh\r\n"),
        (oink_clipboard::dedupe::MARKER_MAC, None, &marker),
    ]);
    let mut result = captured(source.clone());
    let identity = captured_identity(&mut result, &[clip(2).clip], true).unwrap();
    assert_eq!(identity.marker, None);
    let fingerprint = identity.fingerprint.unwrap();
    assert_eq!(
        fingerprint.entries[0].digest,
        Some(oink_foundation::clipboard_dedupe::text_digest("fresh").0)
    );
    assert_eq!(formats(result.as_ref().unwrap()), [NativeFormat::Mac(TEXT.into())]);
}

#[test]
fn deduplication_off_reads_no_content() {
    let source = board(&[(TEXT, Some(StandardFormat::Text), b"not read")]);
    let mut result = captured(source.clone());
    let identity = captured_identity(&mut result, &[], false).unwrap();
    assert!(identity.fingerprint.is_none());
    assert!(source.reads.lock().unwrap().is_empty());
}

#[test]
fn universal_clipboard_content_is_never_read() {
    let source = board(&[
        (TEXT, Some(StandardFormat::Text), b"promised by another Mac"),
        (oink_clipboard::dedupe::UNIVERSAL_CLIPBOARD, None, b""),
    ]);
    let mut result = captured(source.clone());
    let identity = captured_identity(&mut result, &[], true).unwrap();
    assert!(identity.external);
    let fingerprint = identity.fingerprint.unwrap();
    assert!(fingerprint.entries.iter().all(|entry| entry.digest.is_none()));
    assert!(source.reads.lock().unwrap().is_empty(), "promised data is not read");
}

#[test]
fn recent_marker_matches_without_echo_base() {
    let mut recent = VecDeque::new();
    let id = clip(2).clip;
    recent.push_back(Recent {
        clip: id,
        identity: None,
    });
    assert!(recent_marker_match(&recent, id).is_some());
    assert!(recent_marker_match(&recent, clip(3).clip).is_none());
}

#[test]
fn remote_served_image_suppresses_plain_image_and_flattened_png_file_only_when_matching() {
    let png: &[u8] = &[
        137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 2, 0, 0, 0, 2, 8, 6, 0, 0, 0, 114,
        182, 13, 36, 0, 0, 0, 19, 73, 68, 65, 84, 120, 156, 99, 248, 207, 192, 240, 31, 12, 25, 24, 254, 131, 1, 0,
        73, 200, 9, 247, 20, 99, 50, 157, 0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130,
    ];
    let served = vec![oink_clipboard::dedupe::png_digest(png).unwrap()];
    let temp = tempfile::tempdir().unwrap();
    let file_path = temp.path().join("flattened.png");
    std::fs::write(&file_path, png).unwrap();
    let ns = oink_clipboard::content::namespace::Local::clipboard(vec![(
        oink_clipboard::model::NodeId(1),
        file_path,
    )])
    .unwrap();
    let file_provider = Arc::new(Board {
        inventory: Inventory {
            id: OfferId {
                clip: FoundationClipId {
                    origin: DeviceId([0; 32]),
                    seq: 1,
                },
                generation: 1,
            },
            platform: ClipPlatform::Mac,
            items: vec![],
            roots: vec![],
        },
        bytes: vec![],
        reads: Mutex::default(),
        files: Some(ns),
    });
    let mut file_captured = Ok(oink_clipboard::CapturedClipboard {
        snapshot: ClipSnapshot {
            items: vec![],
            sensitivity: Sensitivity::Normal,
            change_count: 2,
        },
        content: Some(file_provider),
    });
    let file_id = captured_identity_with_served_images(&mut file_captured, &[], true, true).unwrap();
    assert_eq!(remote_served_image_echo(&file_id, &served), Some("remote-served-image-file"));
    assert_eq!(
        remote_served_image_echo(
            &file_id,
            &[(Some([0x55; 32]), (16, 16))]
        ),
        None
    );

    let (digest, dims) = served[0];
    let image_entry = dedupe::Entry {
        digest,
        dimensions: Some(dims),
        ..dedupe::Entry::new(0, dedupe::DigestClass::Image)
    };
    let plain_image_id = CapturedIdentity {
        fingerprint: Some(Fingerprint {
            entries: vec![image_entry],
        }),
        external: false,
        marker: None,
        single_image_file: None,
    };
    assert_eq!(remote_served_image_echo(&plain_image_id, &served), Some("remote-served-image"));

    let text_id = CapturedIdentity {
        fingerprint: Some(Fingerprint {
            entries: vec![dedupe::Entry::new(0, dedupe::DigestClass::Text)],
        }),
        external: false,
        marker: None,
        single_image_file: None,
    };
    assert_eq!(remote_served_image_echo(&text_id, &served), None);
}

#[test]
fn non_digest_interlaced_served_image_does_not_suppress_same_dimensions() {
    let digest = [0x42; 32];
    let dims = (1920, 1080);
    let digested_served = vec![(Some(digest), dims)];
    let undigested_served = vec![(None, dims)];

    let digested_image = CapturedIdentity {
        fingerprint: Some(Fingerprint {
            entries: vec![dedupe::Entry {
                digest: Some(digest),
                dimensions: Some(dims),
                ..dedupe::Entry::new(0, dedupe::DigestClass::Image)
            }],
        }),
        external: false,
        marker: None,
        single_image_file: None,
    };
    let undigested_image = CapturedIdentity {
        fingerprint: Some(Fingerprint {
            entries: vec![dedupe::Entry {
                digest: None,
                dimensions: Some(dims),
                ..dedupe::Entry::new(0, dedupe::DigestClass::Image)
            }],
        }),
        external: false,
        marker: None,
        single_image_file: None,
    };
    let undigested_file = CapturedIdentity {
        fingerprint: Some(Fingerprint {
            entries: vec![dedupe::Entry::new(0, dedupe::DigestClass::File)],
        }),
        external: false,
        marker: None,
        single_image_file: Some((None, dims)),
    };

    assert_eq!(remote_served_image_echo(&undigested_image, &digested_served), None);
    assert_eq!(remote_served_image_echo(&undigested_image, &undigested_served), None);
    assert_eq!(remote_served_image_echo(&digested_image, &undigested_served), None);
    assert_eq!(remote_served_image_echo(&undigested_file, &digested_served), None);
    assert_eq!(remote_served_image_echo(&undigested_file, &undigested_served), None);
}
