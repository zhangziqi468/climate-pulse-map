# 气候脉搏 CLIMATE PULSE · 全球极端天气与旱涝灾害实时感知图谱

> 中国科学院大学《现代地图学 · 互联网地图学》（2026）课程实践作品

## 1. 项目简介与科学问题

本项目围绕**全球气候变化下的极端天气与旱涝灾害空间格局**，构建了一个支持 **2D 墨卡托 ↔ 3D Globe 地球切换**、**多维制图语法对比**、**中国七大流域精细监测**以及**点击任意点位实时气象水文诊断**的交互式 Web 地图应用。

### 核心交互功能
- **地球听诊器（Click Probe）**：点击地图任意经纬度或中国 36 个代表性监测站点，前端通过 `Turf.js` 扫描周边 500 km 内的极端灾害事件，并实时调用 **Open-Meteo Weather & GloFAS Flood API** 绘制该地过去 7 天 + 未来 7 天气温、降水与河道径流双轴趋势图（`ECharts`）。
- **区域快捷导览**：支持在“全球 3D 地球”与“聚焦中国、长江流域、华北平原、青藏高原、华南沿海”之间平滑运镜（`flyTo`）。
- **四维制图语法切换**：同一份数据支持 **点状分布（Point）**、**核密度热力场（Heatmap）**、**空间聚合（Cluster）** 与 **3D 强度柱（Fill Extrusion）** 四种渲染模式，并配有时间轴演化回放。
- **中国监测网多指标编码**：针对中国 36 个重点城市与流域站点，支持切换**实时气温（°C）**、**表层土壤湿度（干旱信号）**、**河道径流距平比（洪涝信号）**与**近 7 日降水平衡（P − ET₀）**。

---

## 2. 真实数据源与合规说明

| 数据集 | 来源 | 更新方式 | 本地快照 |
| :--- | :--- | :--- | :--- |
| 全球极端灾害（干旱 DR / 洪涝 FL / 野火 WF / 气旋 TC） | [UN/JRC GDACS API](https://www.gdacs.org/) | 本地快照兜底 + 一键实时拉取 | `data/gdacs_snapshot.geojson` |
| 中国 36 站气象与土壤湿度 | [Open-Meteo Weather API](https://open-meteo.com/) | 本地快照兜底 + 一键实时拉取 | `data/china_stations.geojson` |
| 全球河道径流（洪涝监测） | [Open-Meteo GloFAS Flood API](https://open-meteo.com/en/docs/flood-api) | 点击点位实时按需查询 | 随站点快照同步保存 |

- **国家版图合规说明**：默认采用纯暗色海陆底图（CARTO Dark No-Labels）与 ESRI 卫星影像，**不加载任何海外政治国界线**，从源头杜绝错绘风险；同时支持在面板中输入天地图 Token 叠加自然资源部标准注记（审图号 `GS(2024)0650号`）。

---

## 3. 本地运行与 GitHub Pages 部署

### 本地运行
```powershell
# 1. （可选）刷新本地真实数据快照
powershell -ExecutionPolicy Bypass -File .\scripts\fetch_data.ps1

# 2. 启动本地静态服务器（避免 file:// 协议 CORS 报错）
python -m http.server 8000
# 或使用 VS Code Live Server 插件打开 index.html
```
浏览器访问 `http://localhost:8000`。

### GitHub Pages 部署
1. 将本仓库推送至 GitHub 仓库（确保包含 `.nojekyll` 或纯静态文件）。
2. 在仓库 `Settings -> Pages` 中选择 `Deploy from a branch`（`main` / `/ (root)`）。
3. 全部资源均使用相对路径（`./data/...`），部署后即可公网直接访问。
