# Storage module

## Trách nhiệm

Cung cấp abstraction lưu, mở và xóa file cho submissions và exercise assets.

## Adapter

- Local: mặc định development; key `local:<path>`.
- Google Drive: dùng khi `STORAGE_DRIVER=google-drive`; hỗ trợ OAuth shared account hoặc Workspace domain-wide delegation; key `drive:...`.
- Cloudinary: ưu tiên cho exercise image khi có `CLOUDINARY_URL`; key `cloudinary:image:<publicId>`.

`StorageService.store()` dùng adapter file chính. `storeImage()` dùng Cloudinary nếu configured, nếu không fallback adapter chính. `open/remove()` route theo prefix của storage key.

## Invariants

- Adapter sở hữu việc dọn temporary file sau khi store hoàn tất/thất bại.
- Caller chịu trách nhiệm dọn object đã upload nếu database commit thất bại.
- Không suy ra adapter từ environment khi mở/xóa; luôn dùng prefix đã lưu.
- Workspace delegation cần teacher email thuộc domain cấu hình.
- Không log secret hoặc private key.

## File chính

- `storage.service.ts`, `storage.types.ts`, `storage.module.ts`.
- `local-storage.adapter.ts`, `google-drive.adapter.ts`, `cloudinary-storage.adapter.ts`.
- `cloudinary-client.ts` và scripts smoke/auth trong `apps/api/src/scripts`.
