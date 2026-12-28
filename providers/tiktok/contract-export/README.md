# Export TikTok automation descriptors

Use a clean checkout of the same signer commit selected by the TikTok provider. Run the exporter from the RemakeLive Studio checkout.

```sh
python3 providers/tiktok/contract-export/export.py ../tiktok-signer
python3 providers/tiktok/contract-export/export.py ../tiktok-signer --check
```

The exporter builds the signer's descriptor registry and writes a deterministic snapshot to `crates/tiktools-contracts/src/tiktok/descriptor_snapshot.rs`. The snapshot carries the signer revision, protobuf field metadata, and the mapping from TikTok method names to their descriptors. Review the generated automation contracts after changing a signer revision.

The protobuf data comes from `isaackogan/TikTok-Webcast-Protobuf` via the signer. The snapshot carries the upstream license in `crates/tiktools-contracts/src/tiktok/LICENSE.protobuf`.
The RemakeLive Studio build reads the checked-in snapshot as static data and does not run this exporter.
