const path = require("path");
const dotenv = require("dotenv");
dotenv.config({ path: path.join(__dirname, ".env"), quiet: true });

const REQUIRED_ENV = ["DATABASE_URL", "JWT_SECRET"];
const missingEnv = REQUIRED_ENV.filter((name) => !process.env[name]);

if (missingEnv.length > 0) {
  console.error(
    `Missing required environment variables: ${missingEnv.join(", ")}`,
  );
  process.exit(1);
}

const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const compression = require("compression");
const morgan = require("morgan");
const { existsSync } = require("fs");
const handleError = require("./middlewares/error");
const app = express();

app.disable("x-powered-by");

// บีบอัดทั้งไฟล์เว็บและ JSON ของ API ก่อนส่งออก — ต้องอยู่บนสุดเพื่อครอบทุก response
// ลูกค้าในร้านเปิดเว็บผ่าน Wi-Fi 2.4GHz ที่ใช้ร่วมกันทั้งร้าน ข้อมูลที่เล็กลงคือความเร็วที่รู้สึกได้
// วัดจากของจริง: ไฟล์ใน dist/assets รวม 1,054 KB เหลือ 330 KB
app.use(compression());

app.use(
  helmet({
    // รันในวง LAN แบบ HTTP (ไม่มี SSL) จึงปิด HSTS ไม่งั้นเบราว์เซอร์บังคับ https แล้วโหลด asset ไม่ได้
    strictTransportSecurity: false,
    contentSecurityPolicy: {
      directives: {
        ...helmet.contentSecurityPolicy.getDefaultDirectives(),
        // blob: จำเป็นสำหรับรูปตัวอย่างก่อนอัปโหลด (URL.createObjectURL) ไม่งั้นขึ้นแต่ alt text
        "img-src": ["'self'", "data:", "blob:", "https://res.cloudinary.com"],
        // รันแบบ HTTP ล้วนในวง LAN จึงเอา directive นี้ออก ไม่งั้นเบราว์เซอร์อัป asset เป็น https แล้วโหลดไม่ได้
        "upgrade-insecure-requests": null,
      },
    },
  }),
);
app.use(
  cors({
    origin: process.env.CLIENT_URL || "http://localhost:5173",
    credentials: true,
  }),
);
app.use(morgan(process.env.NODE_ENV === "production" ? "combined" : "dev"));
app.use(express.json({ limit: "5mb" }));
app.use(
  "/api",
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 1000,
    standardHeaders: true,
    legacyHeaders: false,
  }),
);
app.use(
  "/api/login",
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      message: "เข้าสู่ระบบหลายครั้งเกินไป กรุณารอ 15 นาทีแล้วลองใหม่",
    },
  }),
);

app.use("/api", require("./routes"));

// รูปอะไหล่ผ่านเซิร์ฟเวอร์ในร้าน (เก็บสำเนาจาก Cloudinary) ไม่ต้องล็อกอิน เพราะแท็ก <img> ส่ง token ไม่ได้
// และรูปบน Cloudinary ก็เปิดดูได้อยู่แล้ว รับเฉพาะรูปในโฟลเดอร์ของระบบ (ดู imageCache)
const { serveCachedImage, warmImageCache } = require("./utils/imageCache");
const { warmUpPrinting } = require("./utils/printReceipt");
app.use("/img", serveCachedImage);

const clientDistPath = path.join(__dirname, "..", "client", "dist");
if (existsSync(clientDistPath)) {
  app.use(
    express.static(clientDistPath, {
      // ไฟล์ใน assets มี hash อยู่ในชื่อ เนื้อหาเปลี่ยนเมื่อไรชื่อก็เปลี่ยน จึง cache ยาวได้
      // ส่วน index.html ต้องถามใหม่ทุกครั้ง ไม่งั้นเครื่องที่ถือ HTML เก่าจะไล่ขอไฟล์ที่ถูกลบไปแล้ว
      setHeaders: (res, filePath) => {
        res.setHeader(
          "Cache-Control",
          filePath.endsWith("index.html")
            ? "no-cache"
            : "public, max-age=31536000, immutable",
        );
      },
    }),
  );

  // ส่ง index.html เฉพาะคำขอเปิดหน้าเว็บ ไฟล์ .js ที่หายไปตอน build ใหม่ต้องได้ 404
  // ไม่งั้นเบราว์เซอร์เอา HTML ไปรันเป็น JavaScript แล้วพังเป็นจอดำ
  app.use((req, res, next) => {
    if (req.method !== "GET" || req.path.startsWith("/api")) return next();
    if (path.extname(req.path)) return next(); // มีนามสกุล = ขอไฟล์ ไม่ใช่เปิดหน้า
    if (!req.accepts("html")) return next();
    return res.sendFile(path.join(clientDistPath, "index.html"));
  });
}

app.use((req, res) => {
  res.status(404).json({ message: "ไม่พบเส้นทางที่เรียกใช้งาน" });
});

app.use(handleError);

const PORT = process.env.PORT || 3000;
const server = app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
  warmImageCache().catch(() => {});
  warmUpPrinting().catch(() => {});
});

// เบราว์เซอร์เก็บ TCP connection ไว้ใช้ซ้ำนานเป็นนาที แต่ Node ปิดทิ้งตั้งแต่ 5 วินาที (ค่าเริ่มต้น)
// พนักงานกรอกฟอร์มนานกว่านั้นแล้วกดบันทึก คำขอจึงวิ่งไปบน connection ที่เซิร์ฟเวอร์เพิ่งปิด
// ได้ ECONNRESET ฝั่งเว็บเห็นเป็น ERR_NETWORK ต้องกดซ้ำถึงจะติด — ให้ Node รอนานกว่าเบราว์เซอร์แทน
server.keepAliveTimeout = 65_000;
// ต้องมากกว่า keepAliveTimeout เสมอ ไม่งั้น Node ตัดทิ้งระหว่างรออ่าน header ของคำขอถัดไป
server.headersTimeout = 70_000;
