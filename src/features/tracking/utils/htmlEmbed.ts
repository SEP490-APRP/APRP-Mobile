/**
 * Biến một chuỗi thành literal JS an toàn để chèn vào thẻ <script> của trang bản đồ.
 * Dùng JSON.stringify để thoát nháy, xuống dòng (VD secret CI dán thừa dòng trống ở cuối),
 * và đổi '<' thành \u003c để chuỗi không thể đóng sớm thẻ </script>.
 */
export function toJsStringLiteral(value: string | null | undefined): string {
  return JSON.stringify(value ?? '')
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
}
