# 初雪山谷 · First Snow Valley（纯净在线发布包 · 含完整手势交互 & Phase 1-6 全特性）

本目录为剔除开发期原始大模（`_raw/`）、Blender 工程与离线烘焙脚本后的纯净静态站点发布包，所有依赖均为本地相对路径（零外部 CDN），包含：
1. **主世界（`index.html`）**：Phase 1–5 完整 3A 渲染管线——16-bit 冰川地形、四时段 32-bit HDRI + 室内探针、扫描级 PBR、AgX HDR、3 级 CSM 级联阴影、N8AO、选择性 SSR、体积光、三档画质热切换与圣诞像素风交互加载页。
2. **Phase 3 高精英雄 `.glb` 资产管线（`assets/models/hero/` + `vendor/decoders/`）**：Meshopt + WebP 极致压缩的 21 个英雄模型（AI 写实泰迪熊、壁炉酣睡橘猫、北欧复古扶手椅、胡桃夹子士兵、圣诞老人与驯鹿雪橇、河心雪人、邮筒、烟花台、旋转木马机、许愿灯等 21 个 slot），支持 `glb ↔ procedural` 无损热切换。
3. **Module A（河心圣诞树星云 + 本地离线摄像头手势交互）**：5.2 万粒子 GPU 流场变形 + 内置完整 MediaPipe 手势识别引擎（`vendor/mediapipe/` + `assets/models/gesture_recognizer.task`，支持单/双手比心、握拳/张掌控制圣诞树与星云），全部推理在浏览器本地完成，不上传任何画面。
4. **Module B（木屋 Cycles Lightmap 室内 + 碎纸照片树手办）** & **3D 纸艺立体书子世界（`snow-valley-papercraft/`）**。
5. **Phase 6 玩法包（Gameplay）**：河心岛 cannon-es 真实物理雪人（8 部件可撞散成雪摊、一键复原、按 `E` 换装）、3A 雪球补给站与投掷物理、河岸许愿灯（4 款灯型 + 音乐盒 BGM）、圣诞邮筒（写信 + 微信分享）、烟花发射台、篝火棉花糖、宝丽来相机、木桥→木屋雪径与守林小熊泰迪 NPC 对话。

## 部署方式（开启摄像头手势交互必须使用 HTTPS 或 localhost）
- **在线静态托管（推荐）**：直接将本目录（或解压后的全部文件）上传至 **Cloudflare Pages**、**Vercel**、**Netlify** 或 **GitHub Pages**，平台会自动分配 `https://` 域名，打开后靠近河心圣诞树按 `E`（或点击手势按钮）授权摄像头即可使用手势交互。
- **本地预览**：
  ```bash
  python -m http.server 8125
  ```
  浏览器访问 `http://localhost:8125/` 即可完整体验摄像头手势交互（切勿直接双击 `index.html` 通过 `file://` 打开，浏览器安全策略会阻止摄像头与 WASM 加载）。
