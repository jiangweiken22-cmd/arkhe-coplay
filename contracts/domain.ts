export const GENRES = ["脑洞", "解谜", "反应", "剧情", "经营", "动作", "治愈", "放松", "效率", "设计", "生活"] as const;
export const CHANNELS = ["douyin", "bilibili", "xiaohongshu", "other"] as const;
export const CONTENT_STATUSES = ["idea", "script", "editing", "review", "published", "analyzed"] as const;
export const IP_STAGES = ["observed", "review", "signing", "artwork", "rights", "ready", "licensed"] as const;
export const BRAND_STATUSES = ["submitted", "review", "matched", "in_production", "delivered", "accepted", "closed"] as const;

export const genreLabels: Record<string, string> = Object.fromEntries(GENRES.map((item) => [item, item]));
export const channelLabels: Record<string, string> = { douyin: "抖音", bilibili: "B站", xiaohongshu: "小红书", other: "其他" };
export const contentStatusLabels: Record<string, string> = { idea: "选题", script: "脚本", editing: "剪辑", review: "待审", published: "已发布", analyzed: "已复盘" };
export const ipStageLabels: Record<string, string> = { observed: "数据观察", review: "潜力评审", signing: "联合签约", artwork: "人工重绘", rights: "权属登记", ready: "可商业化", licensed: "已授权" };
export const brandStatusLabels: Record<string, string> = { submitted: "需求提交", review: "需求评审", matched: "已匹配", in_production: "制作中", delivered: "已交付", accepted: "已验收", closed: "已关闭" };
export const gameStatusLabels: Record<string, string> = { draft: "草稿", pending: "待审核", published: "已上架", rejected: "已驳回", archived: "已归档" };

export const sourceLabels: Record<string, string> = { direct: "直接访问", douyin: "抖音", bilibili: "B站", xiaohongshu: "小红书", search: "站内搜索", share: "玩家分享" };
