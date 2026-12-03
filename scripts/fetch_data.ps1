# Fetch real global disaster events (GDACS) and 130+ Global & China climate/hydrology stations (Open-Meteo)
$ErrorActionPreference = "Stop"

$dataDir = Join-Path $PSScriptRoot "..\data"
if (-not (Test-Path $dataDir)) {
    New-Item -ItemType Directory -Path $dataDir | Out-Null
}

Write-Host "1. Fetching GDACS global extreme events (DR, FL, WF, TC)..."
$gdacsUrl = "https://www.gdacs.org/gdacsapi/api/events/geteventlist/SEARCH?eventlist=DR,FL,WF,TC&limit=120"
$gdacsResp = Invoke-RestMethod -Uri $gdacsUrl -Headers @{"Accept"="application/json"; "User-Agent"="ucasmap-climate-observatory/2.0"} -TimeoutSec 30
$gdacsPath = Join-Path $dataDir "gdacs_snapshot.geojson"
[System.IO.File]::WriteAllText($gdacsPath, ($gdacsResp | ConvertTo-Json -Depth 10), [System.Text.UTF8Encoding]::new($false))
Write-Host "Saved GDACS snapshot: $($gdacsResp.features.Count) events"

# 52 China stations (covering 7 major river basins & key climate zones) + 78 Global benchmark stations = 130 stations
$stations = @(
    # --- CHINA: 海河与华北平原 ---
    @{ name="北京"; en="Beijing"; scope="china"; tier=1; continent="亚洲"; region="华北"; basin="海河流域"; lat=39.9042; lon=116.4074 },
    @{ name="天津"; en="Tianjin"; scope="china"; tier=2; continent="亚洲"; region="华北"; basin="海河流域"; lat=39.0842; lon=117.2010 },
    @{ name="石家庄"; en="Shijiazhuang"; scope="china"; tier=2; continent="亚洲"; region="华北"; basin="海河流域"; lat=38.0428; lon=114.5149 },
    @{ name="邯郸"; en="Handan"; scope="china"; tier=3; continent="亚洲"; region="华北"; basin="海河流域"; lat=36.6256; lon=114.5391 },
    # --- CHINA: 黄河流域 ---
    @{ name="西宁"; en="Xining"; scope="china"; tier=2; continent="亚洲"; region="青藏"; basin="黄河上游"; lat=36.6171; lon=101.7782 },
    @{ name="兰州"; en="Lanzhou"; scope="china"; tier=1; continent="亚洲"; region="西北"; basin="黄河上游"; lat=36.0611; lon=103.8343 },
    @{ name="银川"; en="Yinchuan"; scope="china"; tier=2; continent="亚洲"; region="西北"; basin="黄河上游"; lat=38.4872; lon=106.2309 },
    @{ name="呼和浩特"; en="Hohhot"; scope="china"; tier=2; continent="亚洲"; region="华北"; basin="黄河中游"; lat=40.8414; lon=111.7519 },
    @{ name="太原"; en="Taiyuan"; scope="china"; tier=2; continent="亚洲"; region="华北"; basin="黄河中游"; lat=37.8706; lon=112.5489 },
    @{ name="西安"; en="Xi'an"; scope="china"; tier=1; continent="亚洲"; region="西北"; basin="黄河渭河"; lat=34.3416; lon=108.9398 },
    @{ name="郑州"; en="Zhengzhou"; scope="china"; tier=1; continent="亚洲"; region="华中"; basin="黄河下游"; lat=34.7466; lon=113.6253 },
    @{ name="济南"; en="Jinan"; scope="china"; tier=2; continent="亚洲"; region="华东"; basin="黄河下游"; lat=36.6512; lon=117.1201 },
    # --- CHINA: 淮河流域与山东半岛 ---
    @{ name="徐州"; en="Xuzhou"; scope="china"; tier=3; continent="亚洲"; region="华东"; basin="淮河流域"; lat=34.2044; lon=117.2858 },
    @{ name="蚌埠"; en="Bengbu"; scope="china"; tier=3; continent="亚洲"; region="华东"; basin="淮河干流"; lat=32.9163; lon=117.3897 },
    @{ name="合肥"; en="Hefei"; scope="china"; tier=2; continent="亚洲"; region="华东"; basin="淮河/巢湖"; lat=31.8206; lon=117.2272 },
    @{ name="青岛"; en="Qingdao"; scope="china"; tier=2; continent="亚洲"; region="华东"; basin="胶东沿海"; lat=36.0671; lon=120.3826 },
    # --- CHINA: 长江流域（上中下游全覆盖） ---
    @{ name="攀枝花"; en="Panzhihua"; scope="china"; tier=3; continent="亚洲"; region="西南"; basin="金沙江"; lat=26.5823; lon=101.7186 },
    @{ name="昆明"; en="Kunming"; scope="china"; tier=2; continent="亚洲"; region="西南"; basin="金沙江/滇池"; lat=24.8801; lon=102.8329 },
    @{ name="成都"; en="Chengdu"; scope="china"; tier=1; continent="亚洲"; region="西南"; basin="长江岷江"; lat=30.5728; lon=104.0668 },
    @{ name="宜宾"; en="Yibin"; scope="china"; tier=3; continent="亚洲"; region="西南"; basin="长江干流起点"; lat=28.7518; lon=104.6433 },
    @{ name="重庆"; en="Chongqing"; scope="china"; tier=1; continent="亚洲"; region="西南"; basin="长江上游"; lat=29.5630; lon=106.5516 },
    @{ name="贵阳"; en="Guiyang"; scope="china"; tier=2; continent="亚洲"; region="西南"; basin="长江乌江"; lat=26.6470; lon=106.6302 },
    @{ name="三峡宜昌"; en="Yichang"; scope="china"; tier=2; continent="亚洲"; region="华中"; basin="长江三峡"; lat=30.6919; lon=111.2865 },
    @{ name="武汉"; en="Wuhan"; scope="china"; tier=1; continent="亚洲"; region="华中"; basin="长江中游"; lat=30.5928; lon=114.3055 },
    @{ name="长沙"; en="Changsha"; scope="china"; tier=2; continent="亚洲"; region="华中"; basin="洞庭湖湘江"; lat=28.2282; lon=112.9388 },
    @{ name="岳阳"; en="Yueyang"; scope="china"; tier=3; continent="亚洲"; region="华中"; basin="洞庭湖口"; lat=29.3571; lon=113.1289 },
    @{ name="南昌"; en="Nanchang"; scope="china"; tier=2; continent="亚洲"; region="华东"; basin="鄱阳湖赣江"; lat=28.6829; lon=115.8582 },
    @{ name="九江"; en="Jiujiang"; scope="china"; tier=3; continent="亚洲"; region="华东"; basin="鄱阳湖口"; lat=29.7051; lon=116.0019 },
    @{ name="南京"; en="Nanjing"; scope="china"; tier=2; continent="亚洲"; region="华东"; basin="长江下游"; lat=32.0603; lon=118.7969 },
    @{ name="上海"; en="Shanghai"; scope="china"; tier=1; continent="亚洲"; region="华东"; basin="长江入海口"; lat=31.2304; lon=121.4737 },
    # --- CHINA: 东南诸河与台湾 ---
    @{ name="杭州"; en="Hangzhou"; scope="china"; tier=2; continent="亚洲"; region="华东"; basin="钱塘江流域"; lat=30.2741; lon=120.1551 },
    @{ name="福州"; en="Fuzhou"; scope="china"; tier=2; continent="亚洲"; region="华东"; basin="闽江流域"; lat=26.0745; lon=119.2965 },
    @{ name="厦门"; en="Xiamen"; scope="china"; tier=3; continent="亚洲"; region="华东"; basin="东南沿海"; lat=24.4798; lon=118.0894 },
    @{ name="台北"; en="Taipei"; scope="china"; tier=2; continent="亚洲"; region="华东"; basin="淡水河流域"; lat=25.0330; lon=121.5654 },
    @{ name="高雄"; en="Kaohsiung"; scope="china"; tier=3; continent="亚洲"; region="华东"; basin="高屏溪流域"; lat=22.6273; lon=120.3014 },
    # --- CHINA: 珠江流域与华南沿海 ---
    @{ name="南宁"; en="Nanning"; scope="china"; tier=2; continent="亚洲"; region="华南"; basin="珠江西江"; lat=22.8170; lon=108.3665 },
    @{ name="桂林"; en="Guilin"; scope="china"; tier=3; continent="亚洲"; region="华南"; basin="珠江漓江"; lat=25.2736; lon=110.2902 },
    @{ name="梧州"; en="Wuzhou"; scope="china"; tier=3; continent="亚洲"; region="华南"; basin="西江干流"; lat=23.4769; lon=111.2791 },
    @{ name="广州"; en="Guangzhou"; scope="china"; tier=1; continent="亚洲"; region="华南"; basin="珠江三角洲"; lat=23.1291; lon=113.2644 },
    @{ name="深圳"; en="Shenzhen"; scope="china"; tier=2; continent="亚洲"; region="华南"; basin="珠江口"; lat=22.5431; lon=114.0579 },
    @{ name="海口"; en="Haikou"; scope="china"; tier=2; continent="亚洲"; region="华南"; basin="南渡江"; lat=20.0440; lon=110.1999 },
    @{ name="三亚"; en="Sanya"; scope="china"; tier=3; continent="亚洲"; region="华南"; basin="南海北部"; lat=18.2528; lon=109.5120 },
    # --- CHINA: 松花江与辽河（东北） ---
    @{ name="沈阳"; en="Shenyang"; scope="china"; tier=2; continent="亚洲"; region="东北"; basin="辽河流域"; lat=41.8057; lon=123.4315 },
    @{ name="大连"; en="Dalian"; scope="china"; tier=3; continent="亚洲"; region="东北"; basin="辽东沿海"; lat=38.9140; lon=121.6147 },
    @{ name="长春"; en="Changchun"; scope="china"; tier=2; continent="亚洲"; region="东北"; basin="松花江流域"; lat=43.8171; lon=125.3235 },
    @{ name="哈尔滨"; en="Harbin"; scope="china"; tier=1; continent="亚洲"; region="东北"; basin="松花江干流"; lat=45.8038; lon=126.5349 },
    @{ name="海拉尔"; en="Hailar"; scope="china"; tier=3; continent="亚洲"; region="东北"; basin="额尔古纳河"; lat=49.2116; lon=119.7364 },
    # --- CHINA: 青藏高原与西南国际河流、西北内流区 ---
    @{ name="景洪"; en="Jinghong"; scope="china"; tier=3; continent="亚洲"; region="西南"; basin="澜沧江"; lat=22.0074; lon=100.7979 },
    @{ name="拉萨"; en="Lhasa"; scope="china"; tier=1; continent="亚洲"; region="青藏"; basin="雅鲁藏布江"; lat=29.6500; lon=91.1000 },
    @{ name="林芝"; en="Nyingchi"; scope="china"; tier=3; continent="亚洲"; region="青藏"; basin="雅鲁藏布大峡谷"; lat=29.6491; lon=94.3615 },
    @{ name="乌鲁木齐"; en="Urumqi"; scope="china"; tier=1; continent="亚洲"; region="西北"; basin="天山北麓内流区"; lat=43.8256; lon=87.6168 },
    @{ name="喀什"; en="Kashgar"; scope="china"; tier=2; continent="亚洲"; region="西北"; basin="塔里木河流域"; lat=39.4677; lon=75.9897 },

    # --- GLOBAL: 亚洲（除中国外 18 站） ---
    @{ name="东京"; en="Tokyo"; scope="global"; tier=1; continent="亚洲"; region="东亚"; basin="关东平原"; lat=35.6762; lon=139.6503 },
    @{ name="札幌"; en="Sapporo"; scope="global"; tier=2; continent="亚洲"; region="东亚"; basin="石狩川"; lat=43.0618; lon=141.3545 },
    @{ name="首尔"; en="Seoul"; scope="global"; tier=1; continent="亚洲"; region="东亚"; basin="汉江流域"; lat=37.5665; lon=126.9780 },
    @{ name="乌兰巴托"; en="Ulaanbaatar"; scope="global"; tier=1; continent="亚洲"; region="东亚"; basin="图拉河"; lat=47.8864; lon=106.9057 },
    @{ name="曼谷"; en="Bangkok"; scope="global"; tier=1; continent="亚洲"; region="东南亚"; basin="昭披耶河"; lat=13.7563; lon=100.5018 },
    @{ name="胡志明市"; en="Ho Chi Minh"; scope="global"; tier=2; continent="亚洲"; region="东南亚"; basin="湄公河三角洲"; lat=10.8231; lon=106.6297 },
    @{ name="新加坡"; en="Singapore"; scope="global"; tier=1; continent="亚洲"; region="东南亚"; basin="马来半岛南端"; lat=1.3521; lon=103.8198 },
    @{ name="雅加达"; en="Jakarta"; scope="global"; tier=1; continent="亚洲"; region="东南亚"; basin="爪哇岛"; lat=-6.2088; lon=106.8456 },
    @{ name="马尼拉"; en="Manila"; scope="global"; tier=1; continent="亚洲"; region="东南亚"; basin="吕宋岛"; lat=14.5995; lon=120.9842 },
    @{ name="新德里"; en="New Delhi"; scope="global"; tier=1; continent="亚洲"; region="南亚"; basin="恒河亚穆纳河"; lat=28.6139; lon=77.2090 },
    @{ name="孟买"; en="Mumbai"; scope="global"; tier=1; continent="亚洲"; region="南亚"; basin="印度西海岸"; lat=19.0760; lon=72.8777 },
    @{ name="达卡"; en="Dhaka"; scope="global"; tier=1; continent="亚洲"; region="南亚"; basin="恒河-布拉马普特拉河"; lat=23.8103; lon=90.4125 },
    @{ name="卡拉奇"; en="Karachi"; scope="global"; tier=1; continent="亚洲"; region="南亚"; basin="印度河口"; lat=24.8607; lon=67.0011 },
    @{ name="塔什干"; en="Tashkent"; scope="global"; tier=1; continent="亚洲"; region="中亚"; basin="锡尔河流域"; lat=41.2995; lon=69.2401 },
    @{ name="阿斯塔纳"; en="Astana"; scope="global"; tier=2; continent="亚洲"; region="中亚"; basin="伊希姆河"; lat=51.1694; lon=71.4491 },
    @{ name="迪拜"; en="Dubai"; scope="global"; tier=1; continent="亚洲"; region="西亚"; basin="波斯湾干旱带"; lat=25.2048; lon=55.2708 },
    @{ name="利雅得"; en="Riyadh"; scope="global"; tier=1; continent="亚洲"; region="西亚"; basin="阿拉伯高原"; lat=24.7136; lon=46.6753 },
    @{ name="德黑兰"; en="Tehran"; scope="global"; tier=1; continent="亚洲"; region="西亚"; basin="厄尔布尔士南麓"; lat=35.6892; lon=51.3890 },
    @{ name="雅库茨克"; en="Yakutsk"; scope="global"; tier=1; continent="亚洲"; region="北亚"; basin="勒拿河冻土带"; lat=62.0355; lon=129.6755 },
    @{ name="新西伯利亚"; en="Novosibirsk"; scope="global"; tier=1; continent="亚洲"; region="北亚"; basin="鄂毕河流域"; lat=55.0084; lon=82.9357 },

    # --- GLOBAL: 欧洲（15 站） ---
    @{ name="伦敦"; en="London"; scope="global"; tier=1; continent="欧洲"; region="西欧"; basin="泰晤士河"; lat=51.5074; lon=-0.1278 },
    @{ name="巴黎"; en="Paris"; scope="global"; tier=1; continent="欧洲"; region="西欧"; basin="塞纳河流域"; lat=48.8566; lon=2.3522 },
    @{ name="柏林"; en="Berlin"; scope="global"; tier=1; continent="欧洲"; region="中欧"; basin="易北河-施普雷河"; lat=52.5200; lon=13.4050 },
    @{ name="法兰克福"; en="Frankfurt"; scope="global"; tier=2; continent="欧洲"; region="中欧"; basin="莱茵河流域"; lat=50.1109; lon=8.6821 },
    @{ name="马德里"; en="Madrid"; scope="global"; tier=1; continent="欧洲"; region="南欧"; basin="塔霍河流域"; lat=40.4168; lon=-3.7038 },
    @{ name="罗马"; en="Rome"; scope="global"; tier=1; continent="欧洲"; region="南欧"; basin="台伯河地中海"; lat=41.9028; lon=12.4964 },
    @{ name="雅典"; en="Athens"; scope="global"; tier=1; continent="欧洲"; region="南欧"; basin="爱琴海东地中海"; lat=37.9838; lon=23.7275 },
    @{ name="维也纳"; en="Vienna"; scope="global"; tier=1; continent="欧洲"; region="中欧"; basin="多瑙河干流"; lat=48.2082; lon=16.3738 },
    @{ name="华沙"; en="Warsaw"; scope="global"; tier=2; continent="欧洲"; region="东欧"; basin="维斯瓦河"; lat=52.2297; lon=21.0122 },
    @{ name="斯德哥尔摩"; en="Stockholm"; scope="global"; tier=1; continent="欧洲"; region="北欧"; basin="波罗的海"; lat=59.3293; lon=18.0686 },
    @{ name="雷克雅未克"; en="Reykjavik"; scope="global"; tier=1; continent="欧洲"; region="北欧"; basin="北大西洋亚极地"; lat=64.1466; lon=-21.9426 },
    @{ name="莫斯科"; en="Moscow"; scope="global"; tier=1; continent="欧洲"; region="东欧"; basin="伏尔加河水系"; lat=55.7558; lon=37.6173 },
    @{ name="基辅"; en="Kyiv"; scope="global"; tier=2; continent="欧洲"; region="东欧"; basin="第聂伯河"; lat=50.4501; lon=30.5234 },
    @{ name="伊斯坦布尔"; en="Istanbul"; scope="global"; tier=1; continent="欧洲"; region="南欧"; basin="黑海海峡"; lat=41.0082; lon=28.9784 },

    # --- GLOBAL: 北美洲（16 站） ---
    @{ name="纽约"; en="New York"; scope="global"; tier=1; continent="北美洲"; region="北美东岸"; basin="哈德逊河"; lat=40.7128; lon=-74.0060 },
    @{ name="芝加哥"; en="Chicago"; scope="global"; tier=1; continent="北美洲"; region="北美五大湖"; basin="密西西比-五大湖"; lat=41.8781; lon=-87.6298 },
    @{ name="新奥尔良"; en="New Orleans"; scope="global"; tier=2; continent="北美洲"; region="美国南部"; basin="密西西比河口"; lat=29.9511; lon=-90.0715 },
    @{ name="休斯敦"; en="Houston"; scope="global"; tier=1; continent="北美洲"; region="美国南部"; basin="墨西哥湾沿岸"; lat=29.7604; lon=-95.3698 },
    @{ name="迈阿密"; en="Miami"; scope="global"; tier=1; continent="北美洲"; region="北美东南"; basin="佛罗里达半岛"; lat=25.7617; lon=-80.1918 },
    @{ name="丹佛"; en="Denver"; scope="global"; tier=2; continent="北美洲"; region="落基山脉"; basin="普拉特河"; lat=39.7392; lon=-104.9903 },
    @{ name="凤凰城"; en="Phoenix"; scope="global"; tier=1; continent="北美洲"; region="北美西南"; basin="科罗拉多旱区"; lat=33.4484; lon=-112.0740 },
    @{ name="洛杉矶"; en="Los Angeles"; scope="global"; tier=1; continent="北美洲"; region="北美西岸"; basin="南加州地中海区"; lat=34.0522; lon=-118.2437 },
    @{ name="西雅图"; en="Seattle"; scope="global"; tier=2; continent="北美洲"; region="北美西北"; basin="哥伦比亚河区"; lat=47.6062; lon=-122.3321 },
    @{ name="安克雷奇"; en="Anchorage"; scope="global"; tier=1; continent="北美洲"; region="阿拉斯加"; basin="环北极亚寒带"; lat=61.2181; lon=-149.9003 },
    @{ name="多伦多"; en="Toronto"; scope="global"; tier=1; continent="北美洲"; region="加拿大东部"; basin="圣劳伦斯河"; lat=43.6532; lon=-79.3832 },
    @{ name="温哥华"; en="Vancouver"; scope="global"; tier=1; continent="北美洲"; region="加拿大西部"; basin="弗雷泽河口"; lat=49.2827; lon=-123.1207 },
    @{ name="温尼伯"; en="Winnipeg"; scope="global"; tier=2; continent="北美洲"; region="加拿大中部"; basin="红河流域"; lat=49.8951; lon=-97.1384 },
    @{ name="墨西哥城"; en="Mexico City"; scope="global"; tier=1; continent="北美洲"; region="中美洲"; basin="墨西哥高原"; lat=19.4326; lon=-99.1332 },
    @{ name="哈瓦那"; en="Havana"; scope="global"; tier=2; continent="北美洲"; region="加勒比海"; basin="加勒比飓风带"; lat=23.1136; lon=-82.3666 },
    @{ name="巴拿马城"; en="Panama City"; scope="global"; tier=1; continent="北美洲"; region="中美洲"; basin="巴拿马运河区"; lat=8.9824; lon=-79.5199 },

    # --- GLOBAL: 南美洲（11 站） ---
    @{ name="玛瑙斯"; en="Manaus"; scope="global"; tier=1; continent="南美洲"; region="亚马逊盆地"; basin="亚马逊河干流"; lat=-3.1190; lon=-60.0217 },
    @{ name="贝伦"; en="Belem"; scope="global"; tier=2; continent="南美洲"; region="亚马逊河口"; basin="亚马逊入海口"; lat=-1.4558; lon=-48.4902 },
    @{ name="巴西利亚"; en="Brasilia"; scope="global"; tier=2; continent="南美洲"; region="巴西高原"; basin="巴拉那-托坎廷斯"; lat=-15.7975; lon=-47.8919 },
    @{ name="圣保罗"; en="Sao Paulo"; scope="global"; tier=1; continent="南美洲"; region="巴西东南"; basin="铁特河流域"; lat=-23.5505; lon=-46.6333 },
    @{ name="布宜诺斯艾利斯"; en="Buenos Aires"; scope="global"; tier=1; continent="南美洲"; region="拉普拉塔平原"; basin="拉普拉塔河口"; lat=-34.6037; lon=-58.3816 },
    @{ name="圣地亚哥"; en="Santiago"; scope="global"; tier=1; continent="南美洲"; region="安第斯西麓"; basin="迈波河流域"; lat=-33.4489; lon=-70.6693 },
    @{ name="利马"; en="Lima"; scope="global"; tier=1; continent="南美洲"; region="秘鲁沿岸"; basin="太平洋寒流荒漠"; lat=-12.0464; lon=-77.0428 },
    @{ name="波哥大"; en="Bogota"; scope="global"; tier=1; continent="南美洲"; region="南美北部"; basin="马格达莱纳河"; lat=4.7110; lon=-74.0721 },
    @{ name="加拉加斯"; en="Caracas"; scope="global"; tier=2; continent="南美洲"; region="南美北部"; basin="奥里诺科河区"; lat=10.4806; lon=-66.9036 },
    @{ name="拉巴斯"; en="La Paz"; scope="global"; tier=2; continent="南美洲"; region="安第斯高原"; basin="的的喀喀湖区"; lat=-16.4897; lon=-68.1193 },
    @{ name="乌斯怀亚"; en="Ushuaia"; scope="global"; tier=1; continent="南美洲"; region="巴塔哥尼亚"; basin="火地岛亚南极"; lat=-54.8019; lon=-68.3030 },

    # --- GLOBAL: 非洲（11 站） ---
    @{ name="开罗"; en="Cairo"; scope="global"; tier=1; continent="非洲"; region="北非"; basin="尼罗河三角洲"; lat=30.0444; lon=31.2357 },
    @{ name="卡萨布兰卡"; en="Casablanca"; scope="global"; tier=1; continent="非洲"; region="西北非"; basin="摩洛哥大西洋岸"; lat=33.5731; lon=-7.5898 },
    @{ name="达喀尔"; en="Dakar"; scope="global"; tier=1; continent="非洲"; region="西非萨赫勒"; basin="塞内加尔河"; lat=14.7167; lon=-17.4677 },
    @{ name="拉各斯"; en="Lagos"; scope="global"; tier=1; continent="非洲"; region="几内亚湾"; basin="尼日尔河口区"; lat=6.5244; lon=3.3792 },
    @{ name="喀土穆"; en="Khartoum"; scope="global"; tier=2; continent="非洲"; region="东非萨赫勒"; basin="青白尼罗河交汇"; lat=15.5007; lon=32.5599 },
    @{ name="亚的斯亚贝巴"; en="Addis Ababa"; scope="global"; tier=1; continent="非洲"; region="非洲之角"; basin="青尼罗河源区"; lat=9.0320; lon=38.7469 },
    @{ name="内罗毕"; en="Nairobi"; scope="global"; tier=1; continent="非洲"; region="东非高原"; basin="东非大裂谷"; lat=-1.2921; lon=36.8219 },
    @{ name="金沙萨"; en="Kinshasa"; scope="global"; tier=1; continent="非洲"; region="中非盆地"; basin="刚果河干流"; lat=-4.4419; lon=15.2663 },
    @{ name="约翰内斯堡"; en="Johannesburg"; scope="global"; tier=1; continent="非洲"; region="南部非洲"; basin="奥兰治-瓦尔河"; lat=-26.2041; lon=28.0473 },
    @{ name="开普敦"; en="Cape Town"; scope="global"; tier=1; continent="非洲"; region="非洲南端"; basin="好望角地中海区"; lat=-33.9249; lon=18.4241 },
    @{ name="塔那那利佛"; en="Antananarivo"; scope="global"; tier=2; continent="非洲"; region="印度洋西岸"; basin="马达加斯加岛"; lat=-18.8792; lon=47.5079 },

    # --- GLOBAL: 大洋洲（7 站） ---
    @{ name="悉尼"; en="Sydney"; scope="global"; tier=1; continent="大洋洲"; region="澳洲东南"; basin="新南威尔士沿岸"; lat=-33.8688; lon=151.2093 },
    @{ name="墨尔本"; en="Melbourne"; scope="global"; tier=1; continent="大洋洲"; region="澳洲南部"; basin="墨累-达令盆地南"; lat=-37.8136; lon=144.9631 },
    @{ name="布里斯班"; en="Brisbane"; scope="global"; tier=2; continent="大洋洲"; region="澳洲东岸"; basin="昆士兰亚热带"; lat=-27.4698; lon=153.0251 },
    @{ name="珀斯"; en="Perth"; scope="global"; tier=1; continent="大洋洲"; region="澳洲西岸"; basin="天鹅河地中海区"; lat=-31.9505; lon=115.8605 },
    @{ name="达尔文"; en="Darwin"; scope="global"; tier=1; continent="大洋洲"; region="澳洲北部"; basin="北领地季风区"; lat=-12.4634; lon=130.8456 },
    @{ name="奥克兰"; en="Auckland"; scope="global"; tier=1; continent="大洋洲"; region="新西兰"; basin="西南太平洋温带"; lat=-36.8485; lon=174.7633 },
    @{ name="苏瓦"; en="Suva"; scope="global"; tier=2; continent="大洋洲"; region="南太平洋岛国"; basin="斐济热带海域"; lat=-18.1416; lon=178.4419 }
)

Write-Host "2. Fetching Open-Meteo Weather & GloFAS Flood data for $($stations.Count) global + China stations in batches..."

$batchSize = 45
$features = @()

for ($offset = 0; $offset -lt $stations.Count; $offset += $batchSize) {
    $end = [math]::Min($offset + $batchSize - 1, $stations.Count - 1)
    $chunk = $stations[$offset..$end]
    Write-Host "   Batch $offset..$end ($($chunk.Count) stations)..."

    $lats = ($chunk | ForEach-Object { $_.lat }) -join ","
    $lons = ($chunk | ForEach-Object { $_.lon }) -join ","

    $weatherUrl = "https://api.open-meteo.com/v1/forecast?latitude=$lats&longitude=$lons&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,wind_speed_10m,soil_moisture_0_to_1cm&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,et0_fao_evapotranspiration&past_days=7&forecast_days=1&timezone=UTC"
    $weatherResp = Invoke-RestMethod -Uri $weatherUrl -TimeoutSec 35

    $floodUrl = "https://flood-api.open-meteo.com/v1/flood?latitude=$lats&longitude=$lons&daily=river_discharge,river_discharge_mean&past_days=7&forecast_days=1"
    $floodResp = Invoke-RestMethod -Uri $floodUrl -TimeoutSec 35

    for ($i = 0; $i -lt $chunk.Count; $i++) {
        $st = $chunk[$i]
        $w = $weatherResp[$i]
        $fl = $floodResp[$i]

        $tempsMax = @($w.daily.temperature_2m_max | Where-Object { $null -ne $_ })
        $precips = @($w.daily.precipitation_sum | Where-Object { $null -ne $_ })
        $et0s = @($w.daily.et0_fao_evapotranspiration | Where-Object { $null -ne $_ })

        $precip7d = [math]::Round((($precips | Measure-Object -Sum).Sum), 1)
        $et07d = [math]::Round((($et0s | Measure-Object -Sum).Sum), 1)
        $tempMax7d = if ($tempsMax.Count -gt 0) { [math]::Round((($tempsMax | Measure-Object -Maximum).Maximum), 1) } else { $w.current.temperature_2m }

        $discharges = @($fl.daily.river_discharge | Where-Object { $null -ne $_ })
        $dischargeMeans = @($fl.daily.river_discharge_mean | Where-Object { $null -ne $_ })
        $latestDischarge = if ($discharges.Count -gt 0) { [math]::Round($discharges[-1], 2) } else { 0 }
        $meanDischarge = if ($dischargeMeans.Count -gt 0) { [math]::Round($dischargeMeans[-1], 2) } else { 0 }
        $dischargeRatio = if ($meanDischarge -gt 0.1) { [math]::Round($latestDischarge / $meanDischarge, 2) } else { 1.0 }

        $soil = $w.current.soil_moisture_0_to_1cm
        if ($null -eq $soil) { $soil = 0.22 } else { $soil = [math]::Round($soil, 3) }

        $features += @{
            type = "Feature"
            geometry = @{
                type = "Point"
                coordinates = @([math]::Round($st.lon, 4), [math]::Round($st.lat, 4))
            }
            properties = @{
                id = "st_" + ($offset + $i)
                name = $st.name
                en = $st.en
                scope = $st.scope
                tier = $st.tier
                continent = $st.continent
                region = $st.region
                basin = $st.basin
                temp = [math]::Round($w.current.temperature_2m, 1)
                apparent_temp = [math]::Round($w.current.apparent_temperature, 1)
                humidity = $w.current.relative_humidity_2m
                wind = [math]::Round($w.current.wind_speed_10m, 1)
                precip_now = [math]::Round($w.current.precipitation, 1)
                precip_7d = $precip7d
                et0_7d = $et07d
                water_balance_7d = [math]::Round($precip7d - $et07d, 1)
                temp_max_7d = $tempMax7d
                soil_moisture = $soil
                river_discharge = $latestDischarge
                river_discharge_mean = $meanDischarge
                discharge_ratio = $dischargeRatio
                updated_at = $w.current.time
            }
        }
    }
}

$fc = @{
    type = "FeatureCollection"
    metadata = @{
        source = "Open-Meteo Weather & GloFAS Flood API"
        generated_utc = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
        total_count = $features.Count
        china_count = ($features | Where-Object { $_.properties.scope -eq "china" }).Count
        global_count = ($features | Where-Object { $_.properties.scope -eq "global" }).Count
    }
    features = $features
}

$stationsPath = Join-Path $dataDir "climate_stations.geojson"
[System.IO.File]::WriteAllText($stationsPath, ($fc | ConvertTo-Json -Depth 10), [System.Text.UTF8Encoding]::new($false))
# Also keep china_stations.geojson updated for backwards compatibility
$chinaOnly = @{
    type = "FeatureCollection"
    features = @($features | Where-Object { $_.properties.scope -eq "china" })
}
[System.IO.File]::WriteAllText((Join-Path $dataDir "china_stations.geojson"), ($chinaOnly | ConvertTo-Json -Depth 10), [System.Text.UTF8Encoding]::new($false))

Write-Host "Saved $($features.Count) stations ($($fc.metadata.china_count) China + $($fc.metadata.global_count) Global) to $stationsPath"
