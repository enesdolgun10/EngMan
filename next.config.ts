import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Geliştirme sunucusunu telefondan / aynı ağdaki başka cihazdan açabilmek için.
  // Bu olmadan sayfa açılır ama JavaScript yüklenmez; butonlar çalışmaz.
  allowedDevOrigins: ["127.0.0.1", "10.*.*.*", "192.168.*.*", "172.*.*.*"],
};

export default nextConfig;
