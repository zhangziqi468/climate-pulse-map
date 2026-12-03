# 地球水热脉搏 · Earth Hydro-Climate Observatory

> 中国科学院大学《现代地图学 · 互联网地图学》（2026）课程实践作品  
> **在线访问**：<https://zhangziqi468.github.io/climate-pulse-map/>  
> **作者**：张紫祺（202618006010027 / 中国科学院地理科学与资源研究所）

---

## 1. 项目简介与科学问题

本项目围绕**全球气候变化下的极端天气与旱涝灾害空间格局**，借鉴 *Earth Nullschool* 与 *Windy* 的极简沉浸式地球观测理念，构建了一个以 **100% 全屏 3D 地球**为主体、分析面板按需滑出的交互式气候观测台：

### 核心可视化与交互亮点
- **🌬️ 全球实时大气风场粒子流线**：基于 Open-Meteo 全球 84 格网 10m 实测风速与风向矢量，利用 HTML5 Canvas 粒子平流引擎绘制随 3D 地球与缩放视图同步流动的大气环流丝线。
- **🌧️ 全球实时降水雷达与帧动画（RainViewer）**：接入 RainViewer 全球地基多普勒天气雷达实时拼图，支持逐帧播放近 2 小时全球强降水带与气旋云系动态演变。
- **🌡️ 当地 30 年气候变暖条纹（Warming Stripes，1996–2025）**：点击地球上任意城市或经纬度，前端实时从 Open-Meteo ERA5 历史再分析档案拉取该点近 30 年逐日气温并计算年均温距平，现场生成 Ed Hawkins 经典蓝→红变暖条纹与近 10 年升温幅度。
- **🧭 复合干热双变量制图（131 站）**：覆盖全球六大洲 **79 个国际基准站** 与 **52 个中国站点**，采用 3×3 “气温 × 土壤湿度”双变量色彩矩阵（品红色高亮识别“高温 + 极旱”复合极值，亮蓝环叠加河道洪峰超警信号）。
- **📏 地理气候剖面仪（Cross-Section Transect）**：支持预设剖面（长江三级阶梯、胡焕庸线、欧亚纬向）及地图任意两点手绘切片，沿线采样 12 个点的真实 DEM 海拔、气温与土壤湿度。

---

## 2. 真实数据源与合规说明

| 数据集 | 来源 | 说明 | 本地快照 |
| :--- | :--- | :--- | :--- |
| 全球极端灾害（干旱 DR / 洪涝 FL / 野火 WF / 气旋 TC） | [UN/JRC GDACS API](https://www.gdacs.org/) | 全球在案极端灾害与告警等级 | `data/gdacs_snapshot.geojson` |
| 全球及中国 131 站水热指标与 84 格网风场 | [Open-Meteo Weather & GloFAS Flood API](https://open-meteo.com/) | 气温、表层土壤湿度、河道径流、10m 风矢量 | `data/climate_stations.geojson`、`data/wind_grid.json` |
| 30 年历史气候变暖条纹（1996–2025） | [Open-Meteo ERA5 Archive](https://open-meteo.com/en/docs/historical-weather-api) | 点击地球任意点位实时按需计算 | 在线实时查询 |
| 全球实时降水雷达瓦片 | [RainViewer API](https://www.rainviewer.com/api.html) | 地基天气雷达近实时拼图与回放帧 | 在线实时加载 |

- **国家版图合规说明**：默认采用无海外争议政治国界线的纯净海陆底图（Esri Dark Gray / World Imagery），从源头杜绝错绘风险；同时支持在“方法论”弹窗中输入天地图 Token 叠加自然资源部标准中文注记（审图号 `GS(2024)0650号`）。

---

## 3. 本地运行与目录结构

```text
.
├── index.html                   # 沉浸式观测台主页面
├── styles.css                   # 深海玻璃态 Bento HUD 与移动端响应式样式
├── app.js                       # MapLibre 3D 地球 + 风场粒子 + RainViewer + 变暖条纹 + 剖面仪
├── data/
│   ├── climate_stations.geojson # 131 个全球及中国站点实时快照
│   ├── gdacs_snapshot.geojson   # 53 条 UN/JRC GDACS 全球灾害快照
│   └── wind_grid.json           # 84 个全球 10m 风场矢量格网
└── scripts/
    ├── fetch_data.ps1           # 站点与灾害快照更新脚本
    ├── fetch_wind.ps1           # 全球风场格网更新脚本
    └── serve.ps1                # 零依赖本地预览服务器（http://localhost:8000）
```

### 本地预览
```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\serve.ps1
```
浏览器访问 `http://localhost:8000` 即可。
