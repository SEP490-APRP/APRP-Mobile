/**
 * Thay cho mẫu `catch (err: any) { err?.data?.message }` lặp lại ở các trang admin.
 * Nhận `unknown` và tự thu hẹp kiểu, nên không cần `any`.
 * Chỉ lấy message từ body API (err.data.message), giống hành vi cũ; lỗi kỹ thuật
 * như "Failed to fetch" không hiện cho người dùng mà dùng câu fallback tiếng Việt.
 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

const VIETNAMESE_CHARS =
  /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/i

const BACKEND_ERROR_CODE_MAP: Record<number, string> = {
  11001: 'Không tìm thấy chất gây dị ứng.',
  11002: 'Tên chất gây dị ứng đã tồn tại.',
  11003: 'Không tìm thấy tình trạng sức khỏe.',
  11004: 'Tên tình trạng sức khỏe đã tồn tại.',
  11005: 'Không tìm thấy thông tin dinh dưỡng của sản phẩm.',
  11006: 'Không tìm thấy kế hoạch bữa ăn.',
  11007: 'Bạn không có quyền xem hoặc sửa kế hoạch này.',
  11008: 'Không thể chuyển kế hoạch sang trạng thái này.',
  11009:
    'Kho nông sản hiện không có đủ combo rau củ còn hàng phù hợp với yêu cầu (ngân sách, khẩu phần hoặc danh mục bữa) của bạn.',
  11010: 'Combo nông sản này hiện đã hết hàng hoặc tạm thời ngưng cung cấp.',
  11011: 'Món ăn chứa thành phần nằm trong danh mục dị ứng của bạn.',
  11012: 'Tổng chi phí thực đơn vượt quá ngân sách bạn đã đặt ra.',
  11013: 'Dịch vụ AI đang tạm ngưng, vui lòng thử lại sau.',
  11014: 'AI trả về dữ liệu không hợp lệ, vui lòng thử lại.',
  11015: 'Yêu cầu cập nhật hồ sơ đã được xác nhận.',
  11016: 'Không tìm thấy yêu cầu cập nhật hồ sơ.',
  11017: 'Không tìm thấy bữa ăn trong kế hoạch.',
  11018:
    'Loại combo không phù hợp với bữa ăn (Bữa sáng không thể dùng combo trưa/tối và ngược lại).',
  11019:
    "Thực đơn đang ở trạng thái nháp. Vui lòng bấm 'Xác nhận' để bắt đầu theo dõi bữa ăn!",
  11020: 'Thực đơn này đã được lưu trữ, không thể chỉnh sửa thêm!',
  11021: "Thực đơn đã xác nhận không thể xóa. Vui lòng chọn 'Lưu trữ' thay thế!",
}

export function getErrorMessage(
  error: unknown,
  fallback = 'Đã có lỗi xảy ra. Vui lòng thử lại.',
): string {
  if (isRecord(error)) {
    const code =
      (isRecord(error.data) && typeof error.data.code === 'number' ? error.data.code : undefined) ??
      (isRecord(error.response) &&
      isRecord(error.response.data) &&
      typeof error.response.data.code === 'number'
        ? (error.response.data.code as number)
        : undefined)

    let rawMsg: string | undefined
    if (isRecord(error.data) && typeof error.data.message === 'string' && error.data.message.trim()) {
      rawMsg = error.data.message.trim()
    } else if (
      isRecord(error.response) &&
      isRecord(error.response.data) &&
      typeof error.response.data.message === 'string' &&
      error.response.data.message.trim()
    ) {
      rawMsg = error.response.data.message.trim()
    } else if (typeof error.message === 'string' && error.message.trim()) {
      rawMsg = error.message.trim()
    }

    if (rawMsg && VIETNAMESE_CHARS.test(rawMsg)) {
      return rawMsg
    }

    if (code && BACKEND_ERROR_CODE_MAP[code]) {
      return BACKEND_ERROR_CODE_MAP[code]
    }

    if (rawMsg) {
      if (rawMsg.includes('Failed to fetch') || rawMsg.includes('Network Error')) {
        return fallback
      }
      return rawMsg
    }
  }
  return fallback
}
