import type { ConfigContext, ExpoConfig } from 'expo/config'

/**
 * Cấu hình động bọc ngoài app.json.
 * - app.json giữ toàn bộ định danh tĩnh (name, slug, package, extra.eas.projectId) để `eas init` cập nhật tự động.
 * - app.config.ts bật/tắt `usesCleartextTraffic` (cho phép gọi http:// / ws:// tới BE local) theo build profile.
 */
export default ({ config }: ConfigContext): ExpoConfig => {
  const buildProfile = process.env.EAS_BUILD_PROFILE ?? process.env.APP_VARIANT ?? 'development'
  const isProduction = buildProfile === 'production'

  const basePlugins = (config.plugins ?? []).filter((plugin) => {
    const name = Array.isArray(plugin) ? plugin[0] : plugin
    return name !== 'expo-build-properties'
  })

  return {
    ...config,
    name: config.name ?? 'CapNong',
    slug: config.slug ?? 'capnong-mobile',
    plugins: [
      ...basePlugins,
      [
        'expo-build-properties',
        {
          android: {
            // Bản test/local cần HTTP cleartext để nối BE chạy trên IP LAN hoặc 10.0.2.2;
            // bản production bắt buộc HTTPS.
            usesCleartextTraffic: !isProduction,
          },
        },
      ],
    ],
    extra: {
      ...config.extra,
      buildProfile,
    },
  }
}
