# 市场观察原型

顶部市场概览每 8 秒轮播一组行情，每组最多 4 项。可以暂停或翻页，悬停、键盘焦点停留、后台及减少动态效果时停止自动切换。第二栏显示最新交易日 8 只汇金披露相关 ETF 的整体估算净申购或净赎回金额，以及该金额占上一交易日样本规模的比例。图中柱形展示最近 20 个交易日的净申赎，折线展示同期上证指数。点击柱形或「份额明细」可查看指定交易日的各基金贡献、7 只宽基小计和单只 ETF 的每日份额。页面另提供三市成交、申万行业轮动与跨市场收盘概览。

## 数据口径

- 观察池固定为 7 只宽基 ETF 与金融 ETF（510230.SH）。单只基金以亿份展示份额变化。跨基金合计采用人民币金额。日净额取各基金净申赎估算之和，比例分母为各基金上一交易日的份额分别乘以对应未复权收盘价后合计。
- 采用 v2 份额口径，要求前序份额日匹配上一开市日、份额可比、公司行动无歧义，净额须处于已估算状态。8 只净额全部可用才展示当日合计，分母数据缺项时单独留空占比。
- 日度份额覆盖 ETF 全体持有人。具名主体的 ETF 和 A 股持仓在「持仓披露」中按报告期、公告日查看。三市成交覆盖最近 21 个开市日，行业与沪深 300 对齐交易日。全球报价展示各自数据日，美债收益率变动以基点表示。

## 生成与预览

本地输入来自有权访问的 Basic 发行。准备原始 `edition.json`、引用的 `datasets/<sha256>.json` 与窗口内的 `objects/<sha256>.parquet`。生成脚本会校验发行、子清单与所用分区的 SHA-256。第 11 号发行的预览截止日为 2026-11-20，发行哈希为 `7068c01fcb7a24c8c9bc309f415758457f00bed0bf4995d0b221473d35e14d5d`。

安装本工程的后端与前端依赖后，从项目根目录运行以下命令。打包时默认从同级 Dorislab 工程的 `apps/desktop/src/styles` 读取客户端主题样式，其他工作区布局可用 `DORISLAB_DESKTOP_STYLES` 指定该目录。

```powershell
backend/.venv/Scripts/python.exe prototypes/market-observation/build.py <发行缓存目录> --sha256 <预先核实的发行哈希> --as-of 2026-11-20 --output target/market-observation/index.html
node prototypes/market-observation/verify.cjs target/market-observation/index.html <截图目录>
```

生成的 `index.html` 是用于本机评审的离线快照。页面只绘制客户端内容区，独立打开时沿用系统深浅主题，在有研究视图桥接的宿主中接收其外观设置。提问栏可保存一份带发行哈希和数据引用的本地研究草稿，供复制到客户端对话。

桌面本机评审时，生成命令可加 `--snapshot-output target/market-observation/snapshot.json`。Dorislab 的 `market-review` 构建读取该快照并直接复用同一组 React 卡片，原始发行与生成的快照都保留在本机。
