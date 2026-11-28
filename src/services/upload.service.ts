import type { ApiResponse } from '@/types'
import type { UploadFile } from '@/types/upload.types'
import type { UploadResponse } from './upload.types'
import { axiosInstance } from './api/axiosInstance'
import { appendFile, multipartHeaders } from './api/formFile'

export type * from './upload.types'

export const uploadService = {
  /**
   * Tải ảnh lên Cloudinary qua endpoint Backend `POST /upload/image`, trả về URL CDN ở `result.url`.
   * Nhận { uri, name, type } từ expo-image-picker; `appendFile` lo phần khác nhau giữa điện thoại và trình duyệt.
   */
  async uploadImage(
    file: UploadFile,
    folder: string = 'products',
    options?: { moderate?: boolean; productName?: string; categoryId?: number },
  ): Promise<ApiResponse<UploadResponse>> {
    const formData = new FormData()
    await appendFile(formData, 'file', file)
    formData.append('folder', folder)
    if (options?.moderate) {
      formData.append('moderate', 'true')
      if (options.productName) {
        formData.append('productName', options.productName)
      }
      if (options.categoryId !== undefined) {
        formData.append('categoryId', String(options.categoryId))
      }
    }

    const response = await axiosInstance.post<ApiResponse<UploadResponse>>('/upload/image', formData, {
      headers: multipartHeaders(),
      timeout: 60_000,
    })

    return response.data
  },

  /**
   * Tải đa phương tiện (ảnh, video, ghi âm thoại) lên Cloudinary qua endpoint Backend `POST /upload/media`, trả về URL CDN ở `result.url`.
   */
  async uploadMedia(file: UploadFile, folder: string = 'chat'): Promise<ApiResponse<UploadResponse>> {
    const formData = new FormData()
    await appendFile(formData, 'file', file)
    formData.append('folder', folder)

    const response = await axiosInstance.post<ApiResponse<UploadResponse>>('/upload/media', formData, {
      headers: multipartHeaders(),
      timeout: 120_000,
    })

    return response.data
  },
}
