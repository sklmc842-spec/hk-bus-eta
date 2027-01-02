/* ==========================================================================
   HK ETA · Core Static Data, GMB 80M Verified Stops, MTR Catalog & i18n
   ========================================================================== */

window.HK_DATA = (() => {
  // Default GPS reference anchors (used before phone GPS permission or on desktop)
  const ANCHORS = {
    parc: {
      id: 'parc',
      lat: 22.310975,
      lng: 114.176573,
      zh: '君頤峰 Parc Palais',
      en: 'Parc Palais'
    },
    jordan: {
      id: 'jordan',
      lat: 22.30493,
      lng: 114.17173,
      zh: '佐敦站 Jordan Stn',
      en: 'Jordan Stn'
    }
  };

  // Verified GMB 80M (Kowloon) routeId: 2001557, routeSeq: 1 — all 7 stops with WGS84 coordinates
  const GMB_80M = {
    operator: 'GMB',
    region: 'KLN',
    route: '80M',
    routeId: 2001557,
    routeSeq: 1,
    fare: '$5.1',
    titleZh: '君頤峰 ↔ 佐敦站 (循環線)',
    titleEn: 'Parc Palais ↔ Jordan Stn (Circular)',
    serviceHoursZh: '每日 07:00 – 22:00',
    serviceHoursEn: 'Daily 07:00 – 22:00',
    stops: [
      {
        stopSeq: 1,
        stopId: 20003010,
        nameTc: '君頤峰支路 (總站)',
        nameEn: 'Parc Palais Access Rd (Terminus)',
        shortTc: '君頤峰',
        shortEn: 'Parc Palais',
        destTc: '往 佐敦站',
        destEn: 'To Jordan Stn',
        lat: 22.310975,
        lng: 114.176573
      },
      {
        stopSeq: 2,
        stopId: 20002671,
        nameTc: '伊利沙伯醫院 · 賽馬會放射治療大樓',
        nameEn: 'Queen Elizabeth Hosp · JC Oncology Block',
        shortTc: '伊院腫瘤大樓',
        shortEn: 'QEH Oncology',
        destTc: '往 佐敦站',
        destEn: 'To Jordan Stn',
        lat: 22.309015,
        lng: 114.176399
      },
      {
        stopSeq: 3,
        stopId: 20003011,
        nameTc: '北海街',
        nameEn: 'Pak Hoi Street',
        shortTc: '北海街',
        shortEn: 'Pak Hoi St',
        destTc: '往 佐敦站',
        destEn: 'To Jordan Stn',
        lat: 22.30785,
        lng: 114.171886
      },
      {
        stopSeq: 4,
        stopId: 20000995,
        nameTc: '南京街 · 德惠行外 (佐敦站)',
        nameEn: 'Nanking St · David House (Jordan Stn)',
        shortTc: '佐敦站 (南京街)',
        shortEn: 'Jordan Stn',
        destTc: '往 君頤峰',
        destEn: 'To Parc Palais',
        lat: 22.306214,
        lng: 114.172304
      },
      {
        stopSeq: 5,
        stopId: 20003076,
        nameTc: '加士居道20號 · 西洋波會外',
        nameEn: '20 Gascoigne Rd · Club De Recreio',
        shortTc: '西洋波會',
        shortEn: 'Gascoigne Rd',
        destTc: '往 君頤峰',
        destEn: 'To Parc Palais',
        lat: 22.306757,
        lng: 114.17602
      },
      {
        stopSeq: 6,
        stopId: 20002670,
        nameTc: '伊利沙伯醫院 · G座',
        nameEn: 'Queen Elizabeth Hosp · Block G',
        shortTc: '伊院 G座',
        shortEn: 'QEH Block G',
        destTc: '往 君頤峰',
        destEn: 'To Parc Palais',
        lat: 22.309503,
        lng: 114.176127
      },
      {
        stopSeq: 7,
        stopId: 20003010,
        nameTc: '君頤峰支路 (回程終點)',
        nameEn: 'Parc Palais Access Rd (Arrival)',
        shortTc: '君頤峰 (回程)',
        shortEn: 'Parc Palais (Return)',
        destTc: '終點落客站',
        destEn: 'Final Drop-off',
        lat: 22.310975,
        lng: 114.176573
      }
    ]
  };

  // MTR Lines & Key Stations Catalog (with official line colors & WGS84 coordinates)
  const MTR_LINES = {
    TWL: {
      code: 'TWL',
      color: '#e60012',
      nameTc: '荃灣綫',
      nameEn: 'Tsuen Wan Line',
      upDestTc: '往 荃灣',
      upDestEn: 'To Tsuen Wan',
      downDestTc: '往 中環',
      downDestEn: 'To Central'
    },
    KTL: {
      code: 'KTL',
      color: '#00ab4e',
      nameTc: '觀塘綫',
      nameEn: 'Kwun Tong Line',
      upDestTc: '往 調景嶺',
      upDestEn: 'To Tiu Keng Leng',
      downDestTc: '往 黃埔',
      downDestEn: 'To Whampoa'
    },
    ISL: {
      code: 'ISL',
      color: '#007dc5',
      nameTc: '港島綫',
      nameEn: 'Island Line',
      upDestTc: '往 柴灣',
      upDestEn: 'To Chai Wan',
      downDestTc: '往 堅尼地城',
      downDestEn: 'To Kennedy Town'
    },
    TML: {
      code: 'TML',
      color: '#9a3b26',
      nameTc: '屯馬綫',
      nameEn: 'Tuen Ma Line',
      upDestTc: '往 屯門',
      upDestEn: 'To Tuen Mun',
      downDestTc: '往 烏溪沙',
      downDestEn: 'To Wu Kai Sha'
    },
    EAL: {
      code: 'EAL',
      color: '#53b7e8',
      nameTc: '東鐵綫',
      nameEn: 'East Rail Line',
      upDestTc: '往 羅湖 / 落馬洲',
      upDestEn: 'To Lo Wu / Lok Ma Chau',
      downDestTc: '往 金鐘',
      downDestEn: 'To Admiralty'
    },
    TCL: {
      code: 'TCL',
      color: '#f38b00',
      nameTc: '東涌綫',
      nameEn: 'Tung Chung Line',
      upDestTc: '往 東涌',
      upDestEn: 'To Tung Chung',
      downDestTc: '往 香港',
      downDestEn: 'To Hong Kong'
    },
    TKL: {
      code: 'TKL',
      color: '#7d499d',
      nameTc: '將軍澳綫',
      nameEn: 'Tseung Kwan O Line',
      upDestTc: '往 寶琳 / 康城',
      upDestEn: 'To Po Lam / LOHAS Park',
      downDestTc: '往 北角',
      downDestEn: 'To North Point'
    },
    SIL: {
      code: 'SIL',
      color: '#b5bd00',
      nameTc: '南港島綫',
      nameEn: 'South Island Line',
      upDestTc: '往 海怡半島',
      upDestEn: 'To South Horizons',
      downDestTc: '往 金鐘',
      downDestEn: 'To Admiralty'
    },
    AEL: {
      code: 'AEL',
      color: '#007078',
      nameTc: '機場快綫',
      nameEn: 'Airport Express',
      upDestTc: '往 機場 / 博覽館',
      upDestEn: 'To Airport / AsiaWorld-Expo',
      downDestTc: '往 香港',
      downDestEn: 'To Hong Kong'
    }
  };

  const MTR_STATIONS = [
    // Tsuen Wan Line
    { line: 'TWL', sta: 'CEN', nameTc: '中環', nameEn: 'Central', lat: 22.2819, lng: 114.1581 },
    { line: 'TWL', sta: 'ADM', nameTc: '金鐘', nameEn: 'Admiralty', lat: 22.279, lng: 114.1646 },
    { line: 'TWL', sta: 'TST', nameTc: '尖沙咀', nameEn: 'Tsim Sha Tsui', lat: 22.2976, lng: 114.1722 },
    { line: 'TWL', sta: 'JOR', nameTc: '佐敦', nameEn: 'Jordan', lat: 22.3049, lng: 114.1717 },
    { line: 'TWL', sta: 'YMT', nameTc: '油麻地', nameEn: 'Yau Ma Tei', lat: 22.3129, lng: 114.1707 },
    { line: 'TWL', sta: 'MOK', nameTc: '旺角', nameEn: 'Mong Kok', lat: 22.3193, lng: 114.1694 },
    { line: 'TWL', sta: 'PRE', nameTc: '太子', nameEn: 'Prince Edward', lat: 22.3245, lng: 114.1683 },
    { line: 'TWL', sta: 'SSP', nameTc: '深水埗', nameEn: 'Sham Shui Po', lat: 22.3307, lng: 114.1622 },
    { line: 'TWL', sta: 'CSW', nameTc: '長沙灣', nameEn: 'Cheung Sha Wan', lat: 22.3354, lng: 114.1563 },
    { line: 'TWL', sta: 'LCK', nameTc: '荔枝角', nameEn: 'Lai Chi Kok', lat: 22.3372, lng: 114.1483 },
    { line: 'TWL', sta: 'MEF', nameTc: '美孚', nameEn: 'Mei Foo', lat: 22.3379, lng: 114.1376 },
    { line: 'TWL', sta: 'TSW', nameTc: '荃灣', nameEn: 'Tsuen Wan', lat: 22.3736, lng: 114.1178 },
    // Tuen Ma Line (nearby Jordan/QEH: Austin, Ho Man Tin, Hung Hom, East TST)
    { line: 'TML', sta: 'AUS', nameTc: '柯士甸', nameEn: 'Austin', lat: 22.3049, lng: 114.1665 },
    { line: 'TML', sta: 'ETS', nameTc: '尖東', nameEn: 'East Tsim Sha Tsui', lat: 22.2955, lng: 114.1753 },
    { line: 'TML', sta: 'HUH', nameTc: '紅磡', nameEn: 'Hung Hom', lat: 22.3029, lng: 114.1816 },
    { line: 'TML', sta: 'HOM', nameTc: '何文田', nameEn: 'Ho Man Tin', lat: 22.3091, lng: 114.1827 },
    { line: 'TML', sta: 'TKW', nameTc: '土瓜灣', nameEn: 'To Kwa Wan', lat: 22.3172, lng: 114.1873 },
    { line: 'TML', sta: 'SUW', nameTc: '宋皇臺', nameEn: 'Sung Wong Toi', lat: 22.326, lng: 114.1912 },
    { line: 'TML', sta: 'KAT', nameTc: '啟德', nameEn: 'Kai Tak', lat: 22.3304, lng: 114.1995 },
    { line: 'TML', sta: 'DIH', nameTc: '鑽石山', nameEn: 'Diamond Hill', lat: 22.3401, lng: 114.2016 },
    { line: 'TML', sta: 'TAW', nameTc: '大圍', nameEn: 'Tai Wai', lat: 22.373, lng: 114.1786 },
    { line: 'TML', sta: 'WKS', nameTc: '烏溪沙', nameEn: 'Wu Kai Sha', lat: 22.429, lng: 114.2439 },
    { line: 'TML', sta: 'TUM', nameTc: '屯門', nameEn: 'Tuen Mun', lat: 22.3953, lng: 113.9731 },
    // Kwun Tong Line
    { line: 'KTL', sta: 'WHA', nameTc: '黃埔', nameEn: 'Whampoa', lat: 22.3051, lng: 114.1897 },
    { line: 'KTL', sta: 'HOM', nameTc: '何文田', nameEn: 'Ho Man Tin', lat: 22.3091, lng: 114.1827 },
    { line: 'KTL', sta: 'YMT', nameTc: '油麻地', nameEn: 'Yau Ma Tei', lat: 22.3129, lng: 114.1707 },
    { line: 'KTL', sta: 'MOK', nameTc: '旺角', nameEn: 'Mong Kok', lat: 22.3193, lng: 114.1694 },
    { line: 'KTL', sta: 'PRE', nameTc: '太子', nameEn: 'Prince Edward', lat: 22.3245, lng: 114.1683 },
    { line: 'KTL', sta: 'KOT', nameTc: '九龍塘', nameEn: 'Kowloon Tong', lat: 22.3369, lng: 114.1761 },
    { line: 'KTL', sta: 'KWT', nameTc: '觀塘', nameEn: 'Kwun Tong', lat: 22.3122, lng: 114.2264 },
    { line: 'KTL', sta: 'TIK', nameTc: '調景嶺', nameEn: 'Tiu Keng Leng', lat: 22.3042, lng: 114.2525 },
    // East Rail Line
    { line: 'EAL', sta: 'ADM', nameTc: '金鐘', nameEn: 'Admiralty', lat: 22.279, lng: 114.1646 },
    { line: 'EAL', sta: 'EXC', nameTc: '會展', nameEn: 'Exhibition Centre', lat: 22.2817, lng: 114.1753 },
    { line: 'EAL', sta: 'HUH', nameTc: '紅磡', nameEn: 'Hung Hom', lat: 22.3029, lng: 114.1816 },
    { line: 'EAL', sta: 'MKK', nameTc: '旺角東', nameEn: 'Mong Kok East', lat: 22.3223, lng: 114.1728 },
    { line: 'EAL', sta: 'KOT', nameTc: '九龍塘', nameEn: 'Kowloon Tong', lat: 22.3369, lng: 114.1761 },
    { line: 'EAL', sta: 'SHT', nameTc: '沙田', nameEn: 'Sha Tin', lat: 22.3826, lng: 114.1879 },
    // Island Line
    { line: 'ISL', sta: 'KET', nameTc: '堅尼地城', nameEn: 'Kennedy Town', lat: 22.2813, lng: 114.1289 },
    { line: 'ISL', sta: 'SHW', nameTc: '上環', nameEn: 'Sheung Wan', lat: 22.2869, lng: 114.1518 },
    { line: 'ISL', sta: 'CEN', nameTc: '中環', nameEn: 'Central', lat: 22.2819, lng: 114.1581 },
    { line: 'ISL', sta: 'ADM', nameTc: '金鐘', nameEn: 'Admiralty', lat: 22.279, lng: 114.1646 },
    { line: 'ISL', sta: 'WAC', nameTc: '灣仔', nameEn: 'Wan Chai', lat: 22.2775, lng: 114.1732 },
    { line: 'ISL', sta: 'CAB', nameTc: '銅鑼灣', nameEn: 'Causeway Bay', lat: 22.2803, lng: 114.1852 },
    { line: 'ISL', sta: 'NOP', nameTc: '北角', nameEn: 'North Point', lat: 22.2908, lng: 114.2007 },
    { line: 'ISL', sta: 'TAK', nameTc: '太古', nameEn: 'Tai Koo', lat: 22.2846, lng: 114.2166 },
    { line: 'ISL', sta: 'CHW', nameTc: '柴灣', nameEn: 'Chai Wan', lat: 22.2643, lng: 114.2371 },
    // Tung Chung & Airport Express (Kowloon Stn is nearby!)
    { line: 'TCL', sta: 'HOK', nameTc: '香港', nameEn: 'Hong Kong', lat: 22.285, lng: 114.158 },
    { line: 'TCL', sta: 'KOW', nameTc: '九龍', nameEn: 'Kowloon', lat: 22.3048, lng: 114.1615 },
    { line: 'TCL', sta: 'OLY', nameTc: '奧運', nameEn: 'Olympic', lat: 22.3177, lng: 114.1603 },
    { line: 'TCL', sta: 'TUC', nameTc: '東涌', nameEn: 'Tung Chung', lat: 22.2892, lng: 113.9412 },
    { line: 'AEL', sta: 'KOW', nameTc: '九龍 (機場快綫)', nameEn: 'Kowloon (Airport Express)', lat: 22.3048, lng: 114.1615 },
    // Tseung Kwan O & South Island
    { line: 'TKL', sta: 'NOP', nameTc: '北角', nameEn: 'North Point', lat: 22.2908, lng: 114.2007 },
    { line: 'TKL', sta: 'TKO', nameTc: '將軍澳', nameEn: 'Tseung Kwan O', lat: 22.3075, lng: 114.26 },
    { line: 'SIL', sta: 'ADM', nameTc: '金鐘', nameEn: 'Admiralty', lat: 22.279, lng: 114.1646 },
    { line: 'SIL', sta: 'OCP', nameTc: '海洋公園', nameEn: 'Ocean Park', lat: 22.2487, lng: 114.1743 }
  ];

  const MTR_STATION_NAME_MAP = {};
  MTR_STATIONS.forEach((s) => {
    MTR_STATION_NAME_MAP[s.sta] = { tc: s.nameTc, en: s.nameEn };
  });
  Object.assign(MTR_STATION_NAME_MAP, {
    LMC: { tc: '落馬洲', en: 'Lok Ma Chau' },
    LOW: { tc: '羅湖', en: 'Lo Wu' },
    LHP: { tc: '康城', en: 'LOHAS Park' },
    POA: { tc: '寶琳', en: 'Po Lam' },
    SOH: { tc: '海怡半島', en: 'South Horizons' },
    AIR: { tc: '機場', en: 'Airport' },
    AWE: { tc: '博覽館', en: 'AsiaWorld-Expo' },
    TAP: { tc: '大埔墟', en: 'Tai Po Market' },
    FAN: { tc: '粉嶺', en: 'Fanling' },
    SHS: { tc: '上水', en: 'Sheung Shui' },
    RAC: { tc: '馬場', en: 'Racecourse' }
  });

  // Destination Hubs for zero-Google-Maps "Go To / 去邊度" Direct Route Finder
  // Featured quick buttons first: Whampoa, TST, Central, Kowloon Tong + bonus popular HK hubs
  const DESTINATION_HUBS = [
    {
      id: 'whampoa',
      featured: true,
      nameTc: '黃埔',
      nameEn: 'Whampoa',
      lat: 22.3051,
      lng: 114.1897,
      radiusM: 850,
      keywords: ['黃埔', 'WHAMPOA', '紅磡', 'HUNG HOM'],
      kmbCandidates: ['8A', '8P', '30X', '2E', '6C', '6F', '115', '212', '8', '12A', '14', '215X'],
      ctbCandidates: ['E23', 'E23A', 'A22'],
      mtrTargets: [
        { line: 'KTL', targetSta: 'WHA', seqOrder: ['WHA', 'HOM', 'YMT', 'MOK', 'PRE', 'KOT', 'KWT', 'TIK'], towardTargetDir: 'DOWN' }
      ],
      tipTc: '由君頤峰可步行往何文田站搭觀塘綫 (1個站直達黃埔)，或到佐敦道/彌敦道搭 30X / 8A',
      tipEn: 'From Parc Palais: walk to Ho Man Tin MTR (1 stop to Whampoa) or take KMB 30X / 8A via Jordan'
    },
    {
      id: 'tst',
      featured: true,
      nameTc: '尖沙咀',
      nameEn: 'TST',
      lat: 22.2976,
      lng: 114.1722,
      radiusM: 850,
      keywords: ['尖沙咀', 'TSIM SHA TSUI', 'TST', '尖東', 'STAR FERRY', '尖沙咀碼頭', '中港碼頭', '麼地道'],
      kmbCandidates: ['203C', '1A', '2', '6', '7', '8', '9', '1', '2C', '8A', '234X', '281A'],
      ctbCandidates: ['A21', '973'],
      mtrTargets: [
        { line: 'TWL', targetSta: 'TST', seqOrder: ['CEN', 'ADM', 'TST', 'JOR', 'YMT', 'MOK', 'PRE', 'SSP', 'CSW', 'LCK', 'MEF', 'TSW'], towardTargetDir: 'AUTO' },
        { line: 'TML', targetSta: 'ETS', seqOrder: ['TUM', 'AUS', 'ETS', 'HUH', 'HOM', 'TKW', 'SUW', 'KAT', 'DIH', 'TAW', 'WKS'], towardTargetDir: 'AUTO' }
      ],
      tipTc: '衛理道/伊院門口有九巴 203C 直達尖東；或搭 80M 到佐敦轉荃灣綫 (1個站到尖沙咀)',
      tipEn: 'KMB 203C stops right on Wylie Rd / QEH to East TST; or GMB 80M to Jordan + 1 MTR stop'
    },
    {
      id: 'central',
      featured: true,
      nameTc: '中環',
      nameEn: 'Central',
      lat: 22.2819,
      lng: 114.1581,
      radiusM: 950,
      keywords: ['中環', 'CENTRAL', '金鐘', 'ADMIRALTY', '港澳碼頭', '中環碼頭', '蒲飛路'],
      kmbCandidates: ['103', '104', '112', '102', '118', '101', '111', '905'],
      ctbCandidates: ['103', '970', '970X', '971', '973', '104', '112'],
      mtrTargets: [
        { line: 'TWL', targetSta: 'CEN', seqOrder: ['CEN', 'ADM', 'TST', 'JOR', 'YMT', 'MOK', 'PRE', 'SSP', 'CSW', 'LCK', 'MEF', 'TSW'], towardTargetDir: 'DOWN' },
        { line: 'ISL', targetSta: 'CEN', seqOrder: ['KET', 'SHW', 'CEN', 'ADM', 'WAC', 'CAB', 'NOP', 'TAK', 'CHW'], towardTargetDir: 'AUTO' }
      ],
      tipTc: '君頤峰/伊院外衛理道有 103 號直達灣仔、金鐘及中環；或佐敦站荃灣綫 3 個站直達中環',
      tipEn: 'Route 103 stops right on Wylie Rd (direct to Wan Chai/Admiralty/Central), or MTR Jordan → Central (3 stops)'
    },
    {
      id: 'kowloon_tong',
      featured: true,
      nameTc: '九龍塘',
      nameEn: 'Kowloon Tong',
      lat: 22.3369,
      lng: 114.1761,
      radiusM: 900,
      keywords: ['九龍塘', 'KOWLOON TONG', '又一城', 'FESTIVAL WALK', '又一村', '大坑東', '浸會'],
      kmbCandidates: ['203C', '103', '7', '208', '81C', '270A', '271', '281A'],
      ctbCandidates: [],
      mtrTargets: [
        { line: 'KTL', targetSta: 'KOT', seqOrder: ['WHA', 'HOM', 'YMT', 'MOK', 'PRE', 'KOT', 'KWT', 'TIK'], towardTargetDir: 'AUTO' },
        { line: 'EAL', targetSta: 'KOT', seqOrder: ['ADM', 'EXC', 'HUH', 'MKK', 'KOT', 'SHT'], towardTargetDir: 'AUTO' }
      ],
      tipTc: '伊院/衛理道有九巴 203C 直達又一城及九龍塘，103 往竹園亦途經九龍塘',
      tipEn: 'KMB 203C on Wylie Rd / QEH goes direct to Festival Walk / Kowloon Tong; 103 northbound also serves Kowloon Tong'
    },
    // Bonus searchable HK hubs (accessible by typing in Go To search)
    {
      id: 'mong_kok',
      featured: false,
      nameTc: '旺角',
      nameEn: 'Mong Kok',
      lat: 22.3193,
      lng: 114.1694,
      radiusM: 800,
      keywords: ['旺角', 'MONG KOK', 'MK', '朗豪坊'],
      kmbCandidates: ['1A', '2', '6', '7', '9', '1', '81', '203C', '270A'],
      ctbCandidates: ['A21', '970', '970X'],
      mtrTargets: [
        { line: 'TWL', targetSta: 'MOK', seqOrder: ['CEN', 'ADM', 'TST', 'JOR', 'YMT', 'MOK', 'PRE', 'SSP', 'CSW', 'LCK', 'MEF', 'TSW'], towardTargetDir: 'AUTO' }
      ]
    },
    {
      id: 'causeway_bay',
      featured: false,
      nameTc: '銅鑼灣',
      nameEn: 'Causeway Bay',
      lat: 22.2803,
      lng: 114.1852,
      radiusM: 850,
      keywords: ['銅鑼灣', 'CAUSEWAY BAY', 'CWB', '時代廣場', '崇光'],
      kmbCandidates: ['103', '102', '112', '116', '108', '170'],
      ctbCandidates: ['103', '102', '112', '116'],
      mtrTargets: [
        { line: 'ISL', targetSta: 'CAB', seqOrder: ['KET', 'SHW', 'CEN', 'ADM', 'WAC', 'CAB', 'NOP', 'TAK', 'CHW'], towardTargetDir: 'AUTO' }
      ]
    },
    {
      id: 'airport',
      featured: false,
      nameTc: '機場',
      nameEn: 'Airport',
      lat: 22.3159,
      lng: 113.9367,
      radiusM: 2500,
      keywords: ['機場', 'AIRPORT', 'HKG', '博覽館'],
      kmbCandidates: [],
      ctbCandidates: ['A21', 'A22', 'E23', 'E23A', 'A20'],
      mtrTargets: [
        { line: 'AEL', targetSta: 'KOW', seqOrder: ['HOK', 'KOW', 'AIR'], towardTargetDir: 'UP' }
      ]
    },
    {
      id: 'hung_hom',
      featured: false,
      nameTc: '紅磡',
      nameEn: 'Hung Hom',
      lat: 22.3029,
      lng: 114.1816,
      radiusM: 850,
      keywords: ['紅磡', 'HUNG HOM', '紅館'],
      kmbCandidates: ['8', '8A', '11K', '11X', '21', '260X', '268B', '269B'],
      ctbCandidates: ['A21', 'E23'],
      mtrTargets: [
        { line: 'TML', targetSta: 'HUH', seqOrder: ['TUM', 'AUS', 'ETS', 'HUH', 'HOM', 'TKW', 'SUW', 'KAT', 'DIH', 'TAW', 'WKS'], towardTargetDir: 'AUTO' }
      ]
    }
  ];

  // Pre-seeded HK Joint KMB + Citybus routes so they are ALWAYS combined instantly (even if CTB catalog is slow)
  const JOINT_KMB_CTB_ROUTES = new Set([
    '101', '101X', '102', '102P', '103', '104', '106', '106A', '106P', '107', '107P',
    '109', '110', '111', '111P', '112', '113', '115', '115P', '116', '117', '118', '118P',
    '170', '171', '171A', '171P', '182', '182X', '302', '307', '307A', '307P',
    '601', '601P', '606', '606A', '606X', '619', '619P', '619X', '641', '671', '671X',
    '680', '680B', '680P', '680X', '681', '681P', '690', '690P', '690S',
    '904', '905', '905A', '905P', '914', '914P', '914X', '948', '948A', '948B', '948E', '948P', '948X',
    'N118', 'N121', 'N122', 'N170', 'N171', 'N182', 'N307', 'N619', 'N680', 'N691'
  ]);

  // Default Pinned Stops (GMB 80M is the core Hero; plus nearby Jordan MTR connections)
  // Users can search and pin ANY KMB, Citybus, GMB, or MTR stop in HK!
  const DEFAULT_PINS = [
    {
      id: 'mtr-TWL-JOR-DOWN',
      operator: 'MTR',
      route: 'TWL',
      line: 'TWL',
      sta: 'JOR',
      dir: 'DOWN',
      stopNameTc: '港鐵 佐敦站',
      stopNameEn: 'MTR Jordan Station',
      destTc: '荃灣綫 · 往 中環',
      destEn: 'Tsuen Wan Line · To Central',
      lat: 22.3049,
      lng: 114.1717,
      presets: ['from_home']
    },
    {
      id: 'mtr-TWL-JOR-UP',
      operator: 'MTR',
      route: 'TWL',
      line: 'TWL',
      sta: 'JOR',
      dir: 'UP',
      stopNameTc: '港鐵 佐敦站',
      stopNameEn: 'MTR Jordan Station',
      destTc: '荃灣綫 · 往 荃灣',
      destEn: 'Tsuen Wan Line · To Tsuen Wan',
      lat: 22.3049,
      lng: 114.1717,
      presets: ['from_home']
    },
    {
      id: 'mtr-TML-HOM-DOWN',
      operator: 'MTR',
      route: 'TML',
      line: 'TML',
      sta: 'HOM',
      dir: 'DOWN',
      stopNameTc: '港鐵 何文田站',
      stopNameEn: 'MTR Ho Man Tin Station',
      destTc: '屯馬綫 · 往 烏溪沙',
      destEn: 'Tuen Ma Line · To Wu Kai Sha',
      lat: 22.3091,
      lng: 114.1827,
      presets: ['going_home']
    },
    {
      id: 'mtr-TWL-TST-UP',
      operator: 'MTR',
      route: 'TWL',
      line: 'TWL',
      sta: 'TST',
      dir: 'UP',
      stopNameTc: '港鐵 尖沙咀站',
      stopNameEn: 'MTR Tsim Sha Tsui Station',
      destTc: '荃灣綫 · 往 荃灣 (經佐敦)',
      destEn: 'Tsuen Wan Line · To Tsuen Wan (via Jordan)',
      lat: 22.2976,
      lng: 114.1722,
      presets: ['going_home']
    }
  ];

  // HKO Weather Icon Code -> Emoji mapping
  function getHkoEmoji(code) {
    const n = Number(code);
    if (n === 50) return '☀️';
    if (n === 51 || n === 52) return '🌤️';
    if (n === 53 || n === 54) return '🌦️';
    if (n === 60 || n === 61) return '☁️';
    if (n === 62 || n === 63) return '🌧️';
    if (n === 64 || n === 65) return '⛈️';
    if (n >= 70 && n <= 77) return '🌙';
    if (n >= 80 && n <= 85) return '💨';
    if (n >= 90 && n <= 93) return '🌡️';
    return '⛅';
  }

  // Bilingual UI Dictionary
  const I18N = {
    zh: {
      appTitle: '香港實時到站',
      loadingLive: '正在連接官方實時數據…',
      updatedAt: (time, sec) => `實時更新 ${time} · ${sec}s`,
      refreshing: '更新中…',
      langBtn: 'EN',
      searchPlaceholder: '輸入路線找最近車站 (如 80M, 1A, 8, A21, 佐敦)…',
      quickChipsLabel: '快搜',
      gpsBtn: '定位',
      gpsActive: '已定位',
      tabs: [
        { id: 'from_home', label: '出門' },
        { id: 'going_home', label: '返屋企' },
        { id: 'go_to', label: '🧭 去邊度' },
        { id: 'nearby', label: '附近 GPS' },
        { id: 'saved', label: '全部收藏' }
      ],
      goToTitle: '去邊度？出發路線建議',
      goToSubtitle: '比較「80M 轉港鐵」、「附近直達巴士」及「直達港鐵」，點擊任意方案查看詳細步驟與步行導航',
      goToSearchPlaceholder: '輸入其他目的地 (如 旺角, 銅鑼灣, 紅磡, 機場)…',
      goToLoading: (dest) => `正在計算前往「${dest}」的最佳方案（含 80M 轉乘、直達巴士及港鐵）…`,
      goToFound: (n, dest) => `找到 ${n} 個前往「${dest}」的方案（點擊展開步驟與導航）`,
      goToEmpty: (dest) => `附近暫未找到直達「${dest}」的路線，可先搭 80M 到佐敦站轉乘港鐵。`,
      goToFastest: '⚡ 推薦最快',
      goToDropoffHint: (stop) => `落車：${stop}`,
      goToWalkBoard: (walkM, distStr) => `步行約 ${walkM} 分 (${distStr})`,
      goToFromLabel: '出發點：',
      goToToLabel: '目的地：',
      goToTotalEst: (m) => `全程約 ${m} 分`,
      goToTypeCombo: '80M + 港鐵轉乘',
      goToTypeBus: '直達巴士',
      goToTypeMtr: '直達港鐵',
      goToTapDetail: '點擊看步驟 ▾',
      goToHideDetail: '收起步驟 ▴',
      goToOpenMap: '🗺️ 地圖步行往車站',
      goToStepWalk: (walkM, distStr, stop) => `步行約 ${walkM} 分鐘 (${distStr}) 前往「${stop}」`,
      goToStepRide: (op, route, dest, rideM, dropoff) => `乘搭 ${op} ${route} (${dest})，車程約 ${rideM} 分鐘，於「${dropoff}」落車`,
      goToStep80m: (waitM, boardStop) => `在「${boardStop}」乘專線小巴 80M（${waitM <= 1 ? '即將到站' : `約 ${waitM} 分到站`}），車程約 6 分鐘到「佐敦站 (南京街)」`,
      goToStepTransferMtr: (detail) => `步行 1 分鐘入佐敦港鐵站：${detail}`,
      goToLogicNote: '排序邏輯：總預計時間 = 步行上車 + 等車 + 預計車程（含轉乘）',
      heroFocusOut: '出門 · 君頤峰 → 佐敦',
      heroFocusIn: '返屋企 · 佐敦 → 君頤峰',
      heroAllStopsTitle: (n) => `循環線全部 ${n} 站實時到站`,
      heroTapStopHint: '點選任意站切換焦點',
      heroCoreTag: '核心專線小巴 · 只顯示實時 GPS',
      gpsEstTag: 'GPS 推算',
      noLiveGps80m: '暫無實時 GPS 小巴',
      outsideHours80m: '服務時間已過 (07:00–22:00)',
      gpsEstSubnote: (retM, depM) => `依實時小巴推算：約 ${retM} 分返抵君頤峰，約 ${depM} 分後開出`,
      fleetTwoLive: (n) => `雙車運作 · 偵測到 ${n} 輛實時小巴`,
      fleetOneLive: '單車運作 · 偵測到 1 輛實時小巴',
      fleetTwoEst: '推測雙車 · 班距約',
      fleetOneEst: '推測單車 · 班距約',
      fleetSchedOnly: '暫無實時 GPS · 依班表推算',
      busLocPrefix: '🚐 現時位置：',
      busLastPassed: (seq, name) => `剛過 #${seq} ${name}`,
      busAtTerminus: (seq, name) => `正於總站 #${seq} ${name} 候命`,
      busStopsAway: (n) => `距你 ${n} 個站`,
      busApproachingYou: '即將到達你所在的車站',
      busReturningParc: (m, depM) => `約 ${m} 分返抵君頤峰（GPS 推算 ~${depM} 分開出）`,
      busHeadingJordan: (m) => `正往佐敦站（約 ${m} 分到達南京街）`,
      busJustPassedTag: '剛過此站',
      noLiveBusYet: '未有實時 GPS 巴士開出',
      legendGpsOnly: '只顯示實時 GPS 班次（已隱藏預定時間表）',
      cushionDropped: (clock, m) => `GPS 訊號暫斷 · 上次追蹤預計 ${clock} (~${m}分)`,
      feedStale: (m) => `官方數據延遲 ${m} 分`,
      patternToggleTitle: '單車 / 雙車時段規律 (自動記錄)',
      patternWeekday: '平日 Mon–Fri',
      patternWeekend: '假日 Sat–Sun',
      patternLegendTwo: '雙車 (~8–11分)',
      patternLegendOne: '單車 (~15分)',
      patternLegendPrior: '官方班表推算',
      patternSamplesNote: (n) => n > 0 ? `已累積 ${n} 次實測樣本（每次打開 App 自動更新）` : '尚未有實測樣本，現顯示官方班表推算（平日10分/假日15分）；每次打開 App 會自動學習！',
      estTag: '推算',
      nearestBadge: '📍 最近車站',
      gpsTag: 'GPS 實時',
      schedTag: '預定班次',
      legendGps: 'GPS 實時定位',
      legendSched: '預定班次 (未開出)',
      minUnit: '分',
      arriving: '即將到達',
      departing: '正在離站',
      noEta: '暫無班次資料',
      walkApprox: (m) => `步行約 ${m} 分鐘`,
      stopsCount: (n) => `${n} 張卡片`,
      smartBadge: '⚡ 最快上車建議',
      smartCompare: '比較',
      smartHide: '收起',
      smartOk: '趕得切',
      smartTight: '較緊迫',
      smartMiss: '可搭下班',
      pinHome: '+ 出門',
      pinReturn: '+ 返屋企',
      pinnedHome: '✓ 出門',
      pinnedReturn: '✓ 返屋企',
      unpin: '移除',
      allStopsBtn: '全部車站',
      searchingRoutes: '正在搜尋香港官方路線資料…',
      opJoint: '聯營',
      flipDirBtn: '⇄ 轉方向',
      selectedStopLabel: '已選車站',
      otherStopsTitle: (n) => `沿線車站 (${n}) · 點擊切換查看到站`,
      navStopBtn: '🗺️ 步行導航',
      searchSummary: (n, q) => `找到 ${n} 個「${q}」方向（直接點選你要去的方向）`,
      exitSearch: '返回儀表板',
      noSearchResults: '找不到相符路線，可試試 KMB (1A, 8, 203C)、聯營 (103, 104, 112)、城巴 (A21) 或 MTR。',
      loadingStops: '正在定位最近車站與實時班次…',
      dirOutbound: '去程',
      dirInbound: '回程',
      weatherTitle: (station) => `天文台 · ${station}`,
      weatherNoWarn: '無特別警告',
      weatherHumidity: (v) => `相對濕度 ${v}%`,
      weatherUv: (v, d) => `紫外線 ${v} (${d})`,
      gpsUsingPhone: '正在使用手機實時 GPS 定位',
      gpsUsingAnchor: '預設定位點：',
      usePhoneGps: '改用手機 GPS',
      footerCredit: '官方開放數據：GMB · KMB · Citybus · MTR · HKO',
      resetBtn: '重置預設',
      toastRefreshed: '已更新全部官方實時到站時間',
      toastGpsOk: '已取得手機 GPS 定位',
      toastGpsFail: '未能取得 GPS，已切換為預設參考點',
      toastPinned: (name, preset) => `已收藏至「${preset}」：${name}`,
      toastUnpinned: (name) => `已移除收藏：${name}`,
      toastReset: '已重置為預設收藏',
      emptyTab: '此分頁暫未有其他收藏車站，可在上方搜尋任何巴士、小巴或港鐵加入！',
      platLabel: (p) => `${p}號月台`,
      otherRoutesHeading: '已收藏路線'
    },
    en: {
      appTitle: 'HK Real-Time ETA',
      loadingLive: 'Connecting to HK live APIs…',
      updatedAt: (time, sec) => `Updated ${time} · ${sec}s`,
      refreshing: 'Refreshing…',
      langBtn: '繁',
      searchPlaceholder: 'Enter route for nearest stop (80M, 1A, 8, A21, Jordan)…',
      quickChipsLabel: 'Quick',
      gpsBtn: 'GPS',
      gpsActive: 'GPS On',
      tabs: [
        { id: 'from_home', label: 'From Home' },
        { id: 'going_home', label: 'Going Home' },
        { id: 'go_to', label: '🧭 Go To' },
        { id: 'nearby', label: 'Nearby GPS' },
        { id: 'saved', label: 'All Saved' }
      ],
      goToTitle: 'Where To? Smart Journey Advisor',
      goToSubtitle: 'Compares 80M + MTR transfer, direct buses & MTR — tap any card for step-by-step directions',
      goToSearchPlaceholder: 'Other destination (Mong Kok, Causeway Bay, Airport)…',
      goToLoading: (dest) => `Calculating best journeys to ${dest} (80M + MTR, direct bus & MTR)…`,
      goToFound: (n, dest) => `${n} journey option(s) to ${dest} (tap any card for steps & map)`,
      goToEmpty: (dest) => `No direct route found nearby to ${dest}. Take GMB 80M to Jordan Stn + MTR.`,
      goToFastest: '⚡ Best Overall',
      goToDropoffHint: (stop) => `Alight: ${stop}`,
      goToWalkBoard: (walkM, distStr) => `~${walkM}m walk (${distStr})`,
      goToFromLabel: 'From:',
      goToToLabel: 'To:',
      goToTotalEst: (m) => `~${m} min total`,
      goToTypeCombo: '80M + MTR Transfer',
      goToTypeBus: 'Direct Bus',
      goToTypeMtr: 'Direct MTR',
      goToTapDetail: 'Steps & Map ▾',
      goToHideDetail: 'Hide Steps ▴',
      goToOpenMap: '🗺️ Walking Directions to Stop',
      goToStepWalk: (walkM, distStr, stop) => `Walk ~${walkM} min (${distStr}) to ${stop}`,
      goToStepRide: (op, route, dest, rideM, dropoff) => `Take ${op} ${route} (${dest}), ~${rideM} min ride, alight at ${dropoff}`,
      goToStep80m: (waitM, boardStop) => `Board GMB 80M at ${boardStop} (${waitM <= 1 ? 'arriving' : `in ~${waitM}m`}), ~6 min ride to Jordan Stn (Nanking St)`,
      goToStepTransferMtr: (detail) => `Walk 1 min into Jordan MTR: ${detail}`,
      goToLogicNote: 'Ranking: Total Est. Time = Walk + Wait + Ride (+ transfer)',
      heroFocusOut: 'Leave · Parc Palais → Jordan',
      heroFocusIn: 'Return · Jordan → Parc Palais',
      heroAllStopsTitle: (n) => `All ${n} Circular Loop Stops · Live`,
      heroTapStopHint: 'Tap any stop to focus',
      heroCoreTag: 'Core Minibus · Live GPS Only',
      gpsEstTag: 'GPS Est.',
      noLiveGps80m: 'No live GPS van yet',
      outsideHours80m: 'Outside hours (07:00–22:00)',
      gpsEstSubnote: (retM, depM) => `From live GPS van: ~${retM}m back to Parc Palais, est. dep ~${depM}m`,
      fleetTwoLive: (n) => `2-Bus Service · ${n} live GPS vans`,
      fleetOneLive: '1-Bus Service · 1 live GPS van',
      fleetTwoEst: 'Likely 2 Buses · gap ~',
      fleetOneEst: 'Likely 1 Bus · gap ~',
      fleetSchedOnly: 'No live GPS · Timetable fallback',
      busLocPrefix: '🚐 Live GPS: ',
      busLastPassed: (seq, name) => `Last passed #${seq} ${name}`,
      busAtTerminus: (seq, name) => `At terminus #${seq} ${name}`,
      busStopsAway: (n) => `${n} stop${n > 1 ? 's' : ''} away`,
      busApproachingYou: 'Approaching your stop now',
      busReturningParc: (m, depM) => `~${m}m to Parc Palais (GPS est. dep ~${depM}m)`,
      busHeadingJordan: (m) => `Heading to Jordan Stn (~${m}m to Nanking St)`,
      busJustPassedTag: 'Just passed',
      noLiveBusYet: 'No live GPS bus on road yet',
      legendGpsOnly: 'Live GPS buses only (scheduled timetable hidden)',
      cushionDropped: (clock, m) => `GPS signal lost · last tracked ${clock} (~${m}m)`,
      feedStale: (m) => `TD feed delayed ${m}m`,
      patternToggleTitle: '1-Bus vs 2-Bus Hourly Pattern (Auto-learning)',
      patternWeekday: 'Weekday Mon–Fri',
      patternWeekend: 'Weekend Sat–Sun',
      patternLegendTwo: '2 Buses (~8–11m)',
      patternLegendOne: '1 Bus (~15m)',
      patternLegendPrior: 'Official schedule prior',
      patternSamplesNote: (n) => n > 0 ? `${n} live observation(s) recorded automatically` : 'No live logs yet — showing official TD prior (10m wkdy / 15m wknd). Auto-learns as you use the app!',
      estTag: 'Est.',
      nearestBadge: '📍 Nearest stop',
      gpsTag: 'Live GPS',
      schedTag: 'Scheduled',
      legendGps: 'Live GPS',
      legendSched: 'Scheduled',
      minUnit: 'min',
      arriving: 'Arriving',
      departing: 'Departing',
      noEta: 'No ETA available',
      walkApprox: (m) => `~${m} min walk`,
      stopsCount: (n) => `${n} cards`,
      smartBadge: '⚡ Best Catch Now',
      smartCompare: 'Compare',
      smartHide: 'Hide',
      smartOk: 'Catchable',
      smartTight: 'Tight',
      smartMiss: 'Next ride',
      pinHome: '+ Home',
      pinReturn: '+ Return',
      pinnedHome: '✓ Home',
      pinnedReturn: '✓ Return',
      unpin: 'Remove',
      allStopsBtn: 'All stops',
      searchingRoutes: 'Searching official HK route catalogs…',
      opJoint: 'Joint',
      flipDirBtn: '⇄ Reverse',
      selectedStopLabel: 'Selected Stop',
      otherStopsTitle: (n) => `All ${n} Stops · Tap any stop for live ETA`,
      navStopBtn: '🗺️ Walk Here',
      searchSummary: (n, q) => `${n} direction(s) for "${q}" — pick your direction directly`,
      exitSearch: 'Back to dashboard',
      noSearchResults: 'No matching route found. Try KMB (1A, 8, 203C), Joint (103, 104, 112), Citybus (A21), or MTR.',
      loadingStops: 'Locating nearest stop & live arrivals…',
      dirOutbound: 'Outbound',
      dirInbound: 'Inbound',
      weatherTitle: (station) => `HKO · ${station}`,
      weatherNoWarn: 'No Warnings',
      weatherHumidity: (v) => `Humidity ${v}%`,
      weatherUv: (v, d) => `UV ${v} (${d})`,
      gpsUsingPhone: 'Using live device GPS location',
      gpsUsingAnchor: 'Anchor:',
      usePhoneGps: 'Use Phone GPS',
      footerCredit: 'Official Open Data: GMB · KMB · Citybus · MTR · HKO',
      resetBtn: 'Reset Defaults',
      toastRefreshed: 'Refreshed all live ETAs',
      toastGpsOk: 'Live GPS location updated',
      toastGpsFail: 'GPS unavailable — using selected anchor',
      toastPinned: (name, preset) => `Pinned to ${preset}: ${name}`,
      toastUnpinned: (name) => `Removed: ${name}`,
      toastReset: 'Restored default pins',
      emptyTab: 'No extra stops pinned in this tab yet. Search any KMB, Citybus, GMB or MTR route above!',
      platLabel: (p) => `Platform ${p}`,
      otherRoutesHeading: 'Pinned Routes'
    }
  };

  return {
    ANCHORS,
    GMB_80M,
    MTR_LINES,
    MTR_STATIONS,
    MTR_STATION_NAME_MAP,
    DESTINATION_HUBS,
    JOINT_KMB_CTB_ROUTES,
    DEFAULT_PINS,
    getHkoEmoji,
    I18N
  };
})();
