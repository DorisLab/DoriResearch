# 市场观察原型

打开生成的 `index.html` 即可浏览。支持 8 只 ETF 的具名披露对比、A 股两期持股对比、三市每日成交、申万一级行业与沪深 300 的相对表现，以及各市场独立日期的报价。窄提问栏可保存一份带发行哈希和引用数据的本地草稿，也可将其复制到客户端对话。

## 生成与预览

本地输入来自有权访问的 Basic 发行。准备原始 `edition.json`、它引用的 `datasets/<sha256>.json` 和窗口内的 `objects/<sha256>.parquet`（同发行契约布局）。从项目根目录运行：

```powershell
backend/.venv/Scripts/python.exe prototypes/market-observation/build.py <发行缓存目录> --sha256 <预先核实的发行哈希> --as-of 2026-11-20 --output target/market-observation/index.html
node prototypes/market-observation/verify.cjs target/market-observation/index.html <截图目录>
```

本次预览取 Basic 第 11 号发行，SHA-256 为 `7068c01fcb7a24c8c9bc309f415758457f00bed0bf4995d0b221473d35e14d5d`。制作工具校验发行、子清单和使用的每个 Parquet。行情读截止日前 60 个自然日，成交取最近 21 个开市日；行业与沪深 300 在同一组交易日上比较。ETF 具名记录按公告日截断。A 股按最近两期可配对的同股票、主体、披露原名和股东口径计算，列出两期期末持股数相同的样本数。境外报价各取最近两期同口径的可用收盘，美债收益率的变动以基点表示。

此版本用于本机设计评审。数据只进入本地生成物，打开页面即可离线使用。已保存的研究草稿保存在当前浏览器。
