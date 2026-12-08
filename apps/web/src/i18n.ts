export type Locale = 'zh-CN' | 'en-US' | 'ja-JP' | 'zh-TW';

export interface Messages {
  allOk: string;
  partialDown: string;
  allDown: string;
  underMaintenance: string;
  searchPlaceholder: string;
  filterAll: string;
  filterUp: string;
  filterDown: string;
  filterMaint: string;
  fullView: string;
  liteView: string;
  refreshIn: string;
  refreshNow: string;
  uptime24h: string;
  avgLatency: string;
  latestPing: string;
  points: string;
  noData: string;
  noMatches: string;
  clearFilter: string;
  editPage: string;
  statusUp: string;
  statusDown: string;
  statusPending: string;
  statusMaint: string;
  incidents: string;
  maintenance: string;
}

export const MESSAGES: Record<Locale, Messages> = {
  'zh-CN': {
    allOk: '所有系统运行正常',
    partialDown: '部分服务异常',
    allDown: '主要服务不可用',
    underMaintenance: '系统维护中',
    searchPlaceholder: '搜索节点名称、分组、标签...',
    filterAll: '全部',
    filterUp: '正常',
    filterDown: '离线',
    filterMaint: '维护',
    fullView: '完整视图',
    liteView: '精简视图',
    refreshIn: '秒后刷新',
    refreshNow: '立即刷新',
    uptime24h: '24h 可用率',
    avgLatency: '平均延迟',
    latestPing: '当前延迟',
    points: '个点',
    noData: '暂无监控数据',
    noMatches: '没有匹配的监控节点',
    clearFilter: '清除筛选',
    editPage: '管理状态页',
    statusUp: '正常',
    statusDown: '离线',
    statusPending: '待定',
    statusMaint: '维护',
    incidents: '系统公告',
    maintenance: '维护计划',
  },
  'en-US': {
    allOk: 'All Systems Operational',
    partialDown: 'Partial Service Disruption',
    allDown: 'Major Service Outage',
    underMaintenance: 'Under Maintenance',
    searchPlaceholder: 'Search monitors, groups, tags...',
    filterAll: 'All',
    filterUp: 'Up',
    filterDown: 'Down',
    filterMaint: 'Maint',
    fullView: 'Full View',
    liteView: 'Lite View',
    refreshIn: 's to refresh',
    refreshNow: 'Refresh',
    uptime24h: '24h Uptime',
    avgLatency: 'Avg Latency',
    latestPing: 'Latest',
    points: 'pts',
    noData: 'No monitoring data',
    noMatches: 'No matching monitors',
    clearFilter: 'Clear filter',
    editPage: 'Edit Page',
    statusUp: 'Up',
    statusDown: 'Down',
    statusPending: 'Pending',
    statusMaint: 'Maint',
    incidents: 'Incidents',
    maintenance: 'Maintenance',
  },
  'ja-JP': {
    allOk: '全システム正常稼働中',
    partialDown: '一部サービスに障害',
    allDown: '主要サービス停止中',
    underMaintenance: 'メンテナンス中',
    searchPlaceholder: 'モニター・グループ・タグを検索...',
    filterAll: 'すべて',
    filterUp: '正常',
    filterDown: '障害',
    filterMaint: 'メンテ',
    fullView: '詳細表示',
    liteView: '簡易表示',
    refreshIn: '秒後に更新',
    refreshNow: '今すぐ更新',
    uptime24h: '24時間稼働率',
    avgLatency: '平均応答',
    latestPing: '最新応答',
    points: '点',
    noData: 'データなし',
    noMatches: '一致するモニターがありません',
    clearFilter: 'リセット',
    editPage: 'ステータス管理',
    statusUp: '正常',
    statusDown: '障害',
    statusPending: '確認中',
    statusMaint: 'メンテ',
    incidents: 'お知らせ',
    maintenance: 'メンテナンス',
  },
  'zh-TW': {
    allOk: '所有系統運作正常',
    partialDown: '部分服務異常',
    allDown: '主要服務無法使用',
    underMaintenance: '系統維護中',
    searchPlaceholder: '搜尋節點名稱、群組、標籤...',
    filterAll: '全部',
    filterUp: '正常',
    filterDown: '離線',
    filterMaint: '維護',
    fullView: '完整檢視',
    liteView: '精簡檢視',
    refreshIn: '秒後更新',
    refreshNow: '立即更新',
    uptime24h: '24h 可用率',
    avgLatency: '平均延遲',
    latestPing: '目前延遲',
    points: '個點',
    noData: '暫無監控資料',
    noMatches: '沒有符合的監控節點',
    clearFilter: '清除篩選',
    editPage: '管理狀態頁',
    statusUp: '正常',
    statusDown: '離線',
    statusPending: '待定',
    statusMaint: '維護',
    incidents: '系統公告',
    maintenance: '維護計畫',
  },
};
