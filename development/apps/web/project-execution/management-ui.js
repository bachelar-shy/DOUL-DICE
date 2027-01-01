import {displayAmount} from './monograph-shell.js';
const labels={"en":{"management":"Budget & profit","parties":"Clients & consultants","firmStaff":"Firm staffing","importContract":"Import contract","expense":"Expenses","export":"Accounting review CSV","fee":"Planned fee","logged":"Approved-time value","cost":"Estimated labor cost","planned":"Planned labor cost","contribution":"Estimated contribution","reportedExpense":"Reported expenses","phase":"Phase","currency":"Currency (ISO)","scale":"Minor unit scale","amount":"Amount (minor units, net)","billRate":"Billing rate / hour (minor units)","costRate":"Blended cost / hour (minor units)","source":"Source reference","reason":"Reason","edit":"Edit","add":"Add","name":"Name","role":"Role","client":"Client","consultant":"Consultant","contact":"Contact","email":"Email","phone":"Phone","note":"Note","active":"Active","inactive":"Inactive","date":"Date","category":"Category","description":"Description","hash":"Evidence SHA-256","locator":"Evidence locator","status":"Status","reported":"Reported","void":"Void","contract":"Contract","direction":"Direction","invoice":"Net reported invoices","paid":"Reported allocated cash","estimated":"Scenario only: declared net fee and blended rates, approved hours, reported expenses. Not actual accounting profit; no payment or invoice issuance. Unknown inputs remain unknown.","importNotice":"Upload a text-based PDF (up to 2 MB) or paste text. Explicit phase lines are extracted locally; verify and edit every candidate. OCR and arbitrary unlabelled tables are not supported. Import applies only to an empty registered project.","sourceName":"Source name","pdf":"PDF contract","text":"Contract text","preview":"Extract and review","apply":"Create reviewed phases","confirm":"I reviewed these entries against the contract.","start":"Start","finish":"Finish","evidence":"Source line","noCandidates":"No explicit phase rows found. Add a reviewed phase manually.","addPhase":"Add phase","remove":"Remove","download":"Download review CSV","exportNotice":"Review CSV only. Not an accounting posting; no tax or GL mapping.","unknown":"Unknown","coverage":"Coverage","readOnly":"Read only","noData":"No records","save":"Save","failed":"Access denied, input invalid or data changed. Refresh and review.","utilization":"Approved project hours / declared available hours","plannedUtil":"Planned hours / declared available hours","approvedHours":"Approved hours","plannedHours":"Planned hours","availableHours":"Available hours","coverageDays":"Known days","member":"Person","week":"Week","own":"Own","granted":"Granted people","noGrant":"No granted people or access unavailable.","currentRates":"Current declared blended rates; not historical payroll.","previewTitle":"Contract review","reviewBudget":"Create budget","noBudget":"No budget","reviewSource":"Review source","financeNote":"Project-specific financial grant required.","partyNote":"Project-scoped contact directory; no external invitations.","exported":"Review export","cancel":"Cancel","applied":"Reviewed phases created","noProject":"Select a project","budgetCoverage":"Budgeted phases","expenseNote":"Reported net expenses only; no disbursement or payroll action.","accounting":"Accounting","perm":"Management access","revenue":"Reported net billed revenue","payables":"Reported payable invoices","profit":"Estimated billed contribution","margin":"Estimated margin","budgetTitle":"Budget","profitTitle":"Profit estimates","financialsTitle":"Financials"},"ko":{"management":"\uc6a9\uc5ed\ube44\u00b7\uc218\uc775\uc131","parties":"\ubc1c\uc8fc\ucc98\u00b7\ud611\ub825\uc0ac","firmStaff":"\uc804\uc0ac \uc778\ub825 \ubc30\uce58","importContract":"\uacc4\uc57d\uc11c \uac00\uc838\uc624\uae30","expense":"\ube44\uc6a9","export":"\ud68c\uacc4 \uac80\ud1a0 CSV","fee":"\uacc4\ud68d \uc6a9\uc5ed\ube44","logged":"\uc2b9\uc778 \uacf5\uc218 \ud658\uc0b0\uc561","cost":"\ucd94\uc815 \uc778\uac74\ube44","planned":"\uacc4\ud68d \uc778\uac74\ube44","contribution":"\ucd94\uc815 \uacf5\ud5cc\uc774\uc775","reportedExpense":"\ubcf4\uace0 \ube44\uc6a9","phase":"\uc218\ud589 \ub2e8\uacc4","currency":"\ud1b5\ud654 (ISO)","scale":"\ucd5c\uc18c \ud654\ud3d0 \ub2e8\uc704 \uc790\ub9bf\uc218","amount":"\uae08\uc561 (\ucd5c\uc18c \ub2e8\uc704, \uc138\uc804)","billRate":"\uc2dc\uac04\ub2f9 \uccad\uad6c\ub2e8\uac00 (\ucd5c\uc18c \ub2e8\uc704)","costRate":"\uc2dc\uac04\ub2f9 \uc6d0\uac00\ub2e8\uac00 (\ucd5c\uc18c \ub2e8\uc704)","source":"\uadfc\uac70","reason":"\ubcc0\uacbd \uc0ac\uc720","edit":"\uc218\uc815","add":"\ucd94\uac00","name":"\uba85\uce6d","role":"\uc720\ud615","client":"\ubc1c\uc8fc\ucc98","consultant":"\ud611\ub825\uc0ac","contact":"\ub2f4\ub2f9\uc790","email":"\uc774\uba54\uc77c","phone":"\uc804\ud654","note":"\ube44\uace0","active":"\ud65c\uc131","inactive":"\ube44\ud65c\uc131","date":"\ub0a0\uc9dc","category":"\ubd84\ub958","description":"\ub0b4\uc6a9","hash":"\uadfc\uac70 SHA-256","locator":"\uadfc\uac70 \uc704\uce58","status":"\uc0c1\ud0dc","reported":"\ubcf4\uace0","void":"\ucde8\uc18c","contract":"\uacc4\uc57d","direction":"\uc218\ucde8\u00b7\uc9c0\uae09","invoice":"\ubcf4\uace0 \uc21c\uccad\uad6c\uc561","paid":"\ubcf4\uace0 \uc218\uae08 \ubc30\uc815\uc561","estimated":"\uc120\uc5b8\ub41c \uc138\uc804 \uc6a9\uc5ed\ube44\u00b7\ud3c9\uade0 \ub2e8\uac00\u00b7\uc2b9\uc778 \uacf5\uc218\u00b7\ubcf4\uace0 \ube44\uc6a9\uc5d0 \ub530\ub978 \ucd94\uc815\uce58\uc785\ub2c8\ub2e4. \uc2e4\uc81c \ud68c\uacc4\uc774\uc775, \uccad\uad6c \ubc1c\ud589 \ub610\ub294 \uc9c0\uae09 \uc2b9\uc778 \uac12\uc774 \uc544\ub2d9\ub2c8\ub2e4. \ub204\ub77d \uc785\ub825\uc740 \ubbf8\ud655\uc778\uc73c\ub85c \ud45c\uc2dc\ud569\ub2c8\ub2e4.","importNotice":"\ud14d\uc2a4\ud2b8 PDF(\ucd5c\ub300 2MB)\ub97c \uc62c\ub9ac\uac70\ub098 \uacc4\uc57d\uc11c \ud14d\uc2a4\ud2b8\ub97c \ubd99\uc5ec \ub123\uc2b5\ub2c8\ub2e4. \uba85\uc2dc\ub41c \uc218\ud589 \ub2e8\uacc4 \ud589\uc744 \ub85c\uceec \ucd94\ucd9c\ud558\uba70 \uac01 \ud6c4\ubcf4\ub97c \uac80\ud1a0\u00b7\uc218\uc815\ud574\uc57c \ud569\ub2c8\ub2e4. OCR \ubc0f \ube44\uc815\ud615 \ud45c \uc790\ub3d9 \ucd94\ucd9c\uc740 \ubbf8\uc9c0\uc6d0\uc785\ub2c8\ub2e4. \uc544\uc9c1 \uc218\ud589 \ub2e8\uacc4\uac00 \uc5c6\ub294 \ub4f1\ub85d \ud504\ub85c\uc81d\ud2b8\uc5d0\ub9cc \uc801\uc6a9\ub429\ub2c8\ub2e4.","sourceName":"\uadfc\uac70 \ud30c\uc77c\uba85","pdf":"PDF \uacc4\uc57d\uc11c","text":"\uacc4\uc57d\uc11c \ud14d\uc2a4\ud2b8","preview":"\ucd94\ucd9c \ubc0f \uac80\ud1a0","apply":"\uac80\ud1a0\ud55c \uc218\ud589 \ub2e8\uacc4 \uc0dd\uc131","confirm":"\uc6d0\ubcf8 \uacc4\uc57d\uc11c\uc640 \ub300\uc870\ud574 \uc785\ub825\uac12\uc744 \ud655\uc778\ud588\uc2b5\ub2c8\ub2e4.","start":"\uc2dc\uc791","finish":"\uc644\ub8cc","evidence":"\uc6d0\ubcf8 \ud589","noCandidates":"\uba85\uc2dc\ub41c \ub2e8\uacc4 \ud589\uc744 \ucc3e\uc9c0 \ubabb\ud588\uc2b5\ub2c8\ub2e4. \uac80\ud1a0\ud55c \ub2e8\uacc4\ub97c \uc9c1\uc811 \ucd94\uac00\ud558\uc138\uc694.","addPhase":"\uc218\ud589 \ub2e8\uacc4 \ucd94\uac00","remove":"\uc81c\uc678","download":"\ud68c\uacc4 \uac80\ud1a0 CSV \ub2e4\uc6b4\ub85c\ub4dc","exportNotice":"\uac80\ud1a0\uc6a9 CSV\uc785\ub2c8\ub2e4. \uc2e4\uc81c \ud68c\uacc4 \uc804\uae30\u00b7\uc138\ubb34\u00b7\uacc4\uc815\uacfc\ubaa9 \ub9e4\ud551\uc740 \uc218\ud589\ud558\uc9c0 \uc54a\uc2b5\ub2c8\ub2e4.","unknown":"\ubbf8\ud655\uc778","coverage":"\ud655\uc778 \ubc94\uc704","readOnly":"\uc77d\uae30 \uc804\uc6a9","noData":"\ub4f1\ub85d\ub41c \uae30\ub85d \uc5c6\uc74c","save":"\uc800\uc7a5","failed":"\uc811\uadfc \uad8c\ud55c, \uc785\ub825\uac12 \ub610\ub294 \ubcc0\uacbd \ucda9\ub3cc\uc744 \ud655\uc778\ud558\uc138\uc694.","utilization":"\uc2b9\uc778 \ud504\ub85c\uc81d\ud2b8 \uacf5\uc218 / \uc120\uc5b8\ub41c \uac00\uc6a9 \uacf5\uc218","plannedUtil":"\uacc4\ud68d \uacf5\uc218 / \uc120\uc5b8\ub41c \uac00\uc6a9 \uacf5\uc218","approvedHours":"\uc2b9\uc778 \uacf5\uc218","plannedHours":"\uacc4\ud68d \uacf5\uc218","availableHours":"\uac00\uc6a9 \uacf5\uc218","coverageDays":"\uac00\uc6a9\uc77c \ud655\uc778","member":"\uc9c1\uc6d0","week":"\uc8fc\ucc28","own":"\ubcf8\uc778","granted":"\ubd80\uc5ec\ub41c \uc9c1\uc6d0 \ubc94\uc704","noGrant":"\uc870\ud68c \uad8c\ud55c\uc774 \ubd80\uc5ec\ub41c \uc9c1\uc6d0\uc774 \uc5c6\uac70\ub098 \uc811\uadfc\ud560 \uc218 \uc5c6\uc2b5\ub2c8\ub2e4.","currentRates":"\ud604\uc7ac \uc120\uc5b8 \ud3c9\uade0 \ub2e8\uac00 \uae30\uc900\uc774\uba70 \uacfc\uac70 \uae09\uc5ec \uc6d0\uc7a5\uc774 \uc544\ub2d9\ub2c8\ub2e4.","previewTitle":"\uacc4\uc57d\uc11c \ucd94\ucd9c \uac80\ud1a0","reviewBudget":"\uc608\uc0b0 \ub4f1\ub85d","noBudget":"\uc608\uc0b0 \ubbf8\ub4f1\ub85d","reviewSource":"\uadfc\uac70 \uac80\ud1a0","financeNote":"\ud504\ub85c\uc81d\ud2b8\ubcc4 \uc7ac\ubb34 \uc870\ud68c \uad8c\ud55c\uc774 \ud544\uc694\ud569\ub2c8\ub2e4.","partyNote":"\ud504\ub85c\uc81d\ud2b8 \ubc94\uc704 \uc5f0\ub77d\ucc98\uc785\ub2c8\ub2e4. \uc678\ubd80 \ucd08\ub300\ub294 \ubc1c\uc0dd\ud558\uc9c0 \uc54a\uc2b5\ub2c8\ub2e4.","exported":"\uac80\ud1a0\uc6a9 \ub0b4\ubcf4\ub0b4\uae30","cancel":"\ucde8\uc18c","applied":"\uac80\ud1a0\ub41c \uc218\ud589 \ub2e8\uacc4\uac00 \uc0dd\uc131\ub418\uc5c8\uc2b5\ub2c8\ub2e4.","noProject":"\ud504\ub85c\uc81d\ud2b8 \uc120\ud0dd","budgetCoverage":"\uc608\uc0b0\uc774 \ub4f1\ub85d\ub41c \ub2e8\uacc4","expenseNote":"\ubcf4\uace0 \uc138\uc804 \ube44\uc6a9\ub9cc \ub4f1\ub85d\ud569\ub2c8\ub2e4. \uc9c0\uae09\u00b7\uae09\uc5ec \ucc98\ub9ac \uc5c6\uc74c.","accounting":"\ud68c\uacc4","perm":"\uad00\ub9ac \uad8c\ud55c","revenue":"\ubcf4\uace0 \uc21c\uccad\uad6c \uc218\uc775","payables":"\ubcf4\uace0 \uc9c0\uae09 \uccad\uad6c\uc561","profit":"\uccad\uad6c \uae30\uc900 \ucd94\uc815 \uacf5\ud5cc\uc774\uc775","margin":"\ucd94\uc815 \ub9c8\uc9c4","budgetTitle":"\uc608\uc0b0","profitTitle":"\uc218\uc775\uc131 \ucd94\uc815","financialsTitle":"\uc7ac\ubb34 \uc0c1\uc138"},"vi":{"management":"Ng\u00e2n s\u00e1ch & l\u1ee3i nhu\u1eadn","parties":"Kh\u00e1ch h\u00e0ng & t\u01b0 v\u1ea5n","firmStaff":"Nh\u00e2n l\u1ef1c to\u00e0n c\u00f4ng ty","importContract":"Nh\u1eadp h\u1ee3p \u0111\u1ed3ng","expense":"Chi ph\u00ed","export":"CSV \u0111\u1ed1i chi\u1ebfu k\u1ebf to\u00e1n","fee":"Ph\u00ed k\u1ebf ho\u1ea1ch","logged":"Gi\u00e1 tr\u1ecb gi\u1edd \u0111\u00e3 duy\u1ec7t","cost":"Chi ph\u00ed nh\u00e2n c\u00f4ng \u01b0\u1edbc t\u00ednh","planned":"Chi ph\u00ed nh\u00e2n c\u00f4ng k\u1ebf ho\u1ea1ch","contribution":"L\u00e3i \u0111\u00f3ng g\u00f3p \u01b0\u1edbc t\u00ednh","reportedExpense":"Chi ph\u00ed b\u00e1o c\u00e1o","phase":"Giai \u0111o\u1ea1n","currency":"Ti\u1ec1n t\u1ec7 (ISO)","scale":"S\u1ed1 ch\u1eef s\u1ed1 \u0111\u01a1n v\u1ecb nh\u1ecf nh\u1ea5t","amount":"S\u1ed1 ti\u1ec1n (\u0111\u01a1n v\u1ecb nh\u1ecf nh\u1ea5t, ch\u01b0a thu\u1ebf)","billRate":"\u0110\u01a1n gi\u00e1 t\u00ednh ph\u00ed / gi\u1edd","costRate":"\u0110\u01a1n gi\u00e1 chi ph\u00ed / gi\u1edd","source":"Ngu\u1ed3n","reason":"L\u00fd do","edit":"S\u1eeda","add":"Th\u00eam","name":"T\u00ean","role":"Lo\u1ea1i","client":"Kh\u00e1ch h\u00e0ng","consultant":"T\u01b0 v\u1ea5n","contact":"Li\u00ean h\u1ec7","email":"Email","phone":"\u0110i\u1ec7n tho\u1ea1i","note":"Ghi ch\u00fa","active":"Ho\u1ea1t \u0111\u1ed9ng","inactive":"Ng\u1eebng","date":"Ng\u00e0y","category":"Danh m\u1ee5c","description":"N\u1ed9i dung","hash":"SHA-256 b\u1eb1ng ch\u1ee9ng","locator":"V\u1ecb tr\u00ed b\u1eb1ng ch\u1ee9ng","status":"Tr\u1ea1ng th\u00e1i","reported":"\u0110\u00e3 b\u00e1o c\u00e1o","void":"H\u1ee7y","contract":"H\u1ee3p \u0111\u1ed3ng","direction":"Thu / chi","invoice":"H\u00f3a \u0111\u01a1n r\u00f2ng b\u00e1o c\u00e1o","paid":"Ti\u1ec1n ph\u00e2n b\u1ed5 b\u00e1o c\u00e1o","estimated":"\u01af\u1edbc t\u00ednh t\u1eeb ph\u00ed, \u0111\u01a1n gi\u00e1 khai b\u00e1o, gi\u1edd duy\u1ec7t v\u00e0 chi ph\u00ed b\u00e1o c\u00e1o. Kh\u00f4ng ph\u1ea3i l\u1ee3i nhu\u1eadn k\u1ebf to\u00e1n; kh\u00f4ng ph\u00e1t h\u00e0nh h\u00f3a \u0111\u01a1n hay thanh to\u00e1n.","importNotice":"T\u1ea3i PDF c\u00f3 v\u0103n b\u1ea3n (t\u1ed1i \u0111a 2 MB) ho\u1eb7c d\u00e1n v\u0103n b\u1ea3n. Tr\u00edch xu\u1ea5t c\u1ee5c b\u1ed9 c\u00e1c d\u00f2ng giai \u0111o\u1ea1n r\u00f5 r\u00e0ng, c\u1ea7n ki\u1ec3m tra v\u00e0 s\u1eeda. Kh\u00f4ng OCR; ch\u1ec9 \u00e1p d\u1ee5ng cho d\u1ef1 \u00e1n \u0111\u00e3 \u0111\u0103ng k\u00fd ch\u01b0a c\u00f3 giai \u0111o\u1ea1n.","sourceName":"T\u00ean ngu\u1ed3n","pdf":"PDF h\u1ee3p \u0111\u1ed3ng","text":"V\u0103n b\u1ea3n h\u1ee3p \u0111\u1ed3ng","preview":"Tr\u00edch xu\u1ea5t v\u00e0 ki\u1ec3m tra","apply":"T\u1ea1o giai \u0111o\u1ea1n \u0111\u00e3 ki\u1ec3m tra","confirm":"T\u00f4i \u0111\u00e3 \u0111\u1ed1i chi\u1ebfu v\u1edbi h\u1ee3p \u0111\u1ed3ng.","start":"B\u1eaft \u0111\u1ea7u","finish":"K\u1ebft th\u00fac","evidence":"D\u00f2ng ngu\u1ed3n","noCandidates":"Kh\u00f4ng t\u00ecm th\u1ea5y d\u00f2ng giai \u0111o\u1ea1n r\u00f5 r\u00e0ng. Th\u00eam th\u1ee7 c\u00f4ng.","addPhase":"Th\u00eam giai \u0111o\u1ea1n","remove":"B\u1ecf","download":"T\u1ea3i CSV \u0111\u1ed1i chi\u1ebfu","exportNotice":"CSV ch\u1ec9 \u0111\u1ec3 \u0111\u1ed1i chi\u1ebfu; kh\u00f4ng ghi s\u1ed5, thu\u1ebf ho\u1eb7c \u00e1nh x\u1ea1 t\u00e0i kho\u1ea3n.","unknown":"Ch\u01b0a r\u00f5","coverage":"Ph\u1ea1m vi","readOnly":"Ch\u1ec9 \u0111\u1ecdc","noData":"Ch\u01b0a c\u00f3 d\u1eef li\u1ec7u","save":"L\u01b0u","failed":"Kh\u00f4ng c\u00f3 quy\u1ec1n, d\u1eef li\u1ec7u kh\u00f4ng h\u1ee3p l\u1ec7 ho\u1eb7c \u0111\u00e3 thay \u0111\u1ed5i.","utilization":"Gi\u1edd d\u1ef1 \u00e1n \u0111\u00e3 duy\u1ec7t / gi\u1edd kh\u1ea3 d\u1ee5ng khai b\u00e1o","plannedUtil":"Gi\u1edd k\u1ebf ho\u1ea1ch / gi\u1edd kh\u1ea3 d\u1ee5ng khai b\u00e1o","approvedHours":"Gi\u1edd duy\u1ec7t","plannedHours":"Gi\u1edd k\u1ebf ho\u1ea1ch","availableHours":"Gi\u1edd kh\u1ea3 d\u1ee5ng","coverageDays":"Ng\u00e0y x\u00e1c \u0111\u1ecbnh","member":"Nh\u00e2n vi\u00ean","week":"Tu\u1ea7n","own":"C\u00e1 nh\u00e2n","granted":"Nh\u00e2n vi\u00ean \u0111\u01b0\u1ee3c c\u1ea5p quy\u1ec1n","noGrant":"Kh\u00f4ng c\u00f3 quy\u1ec1n xem nh\u00e2n vi\u00ean.","currentRates":"\u0110\u01a1n gi\u00e1 khai b\u00e1o hi\u1ec7n t\u1ea1i, kh\u00f4ng ph\u1ea3i b\u1ea3ng l\u01b0\u01a1ng l\u1ecbch s\u1eed.","previewTitle":"Ki\u1ec3m tra h\u1ee3p \u0111\u1ed3ng","reviewBudget":"T\u1ea1o ng\u00e2n s\u00e1ch","noBudget":"Ch\u01b0a c\u00f3 ng\u00e2n s\u00e1ch","reviewSource":"Ki\u1ec3m tra ngu\u1ed3n","financeNote":"C\u1ea7n quy\u1ec1n t\u00e0i ch\u00ednh theo d\u1ef1 \u00e1n.","partyNote":"Danh b\u1ea1 theo d\u1ef1 \u00e1n; kh\u00f4ng g\u1eedi l\u1eddi m\u1eddi b\u00ean ngo\u00e0i.","exported":"Xu\u1ea5t \u0111\u1ed1i chi\u1ebfu","cancel":"H\u1ee7y","applied":"\u0110\u00e3 t\u1ea1o giai \u0111o\u1ea1n \u0111\u01b0\u1ee3c ki\u1ec3m tra","noProject":"Ch\u1ecdn d\u1ef1 \u00e1n","budgetCoverage":"Giai \u0111o\u1ea1n c\u00f3 ng\u00e2n s\u00e1ch","expenseNote":"Chi ph\u00ed ch\u01b0a thu\u1ebf \u0111\u00e3 b\u00e1o c\u00e1o; kh\u00f4ng thanh to\u00e1n ho\u1eb7c tr\u1ea3 l\u01b0\u01a1ng.","accounting":"K\u1ebf to\u00e1n","perm":"Quy\u1ec1n qu\u1ea3n l\u00fd","revenue":"Doanh thu r\u00f2ng \u0111\u00e3 b\u00e1o c\u00e1o","payables":"H\u00f3a \u0111\u01a1n ph\u1ea3i tr\u1ea3 \u0111\u00e3 b\u00e1o c\u00e1o","profit":"L\u00e3i \u0111\u00f3ng g\u00f3p \u01b0\u1edbc t\u00ednh","margin":"Bi\u00ean l\u1ee3i nhu\u1eadn \u01b0\u1edbc t\u00ednh","budgetTitle":"Ng\u00e2n s\u00e1ch","profitTitle":"\u01af\u1edbc t\u00ednh l\u1ee3i nhu\u1eadn","financialsTitle":"T\u00e0i ch\u00ednh"}};
export const managementLabels=locale=>labels[locale]??labels.en;
const el=(tag,text)=>{const e=document.createElement(tag);if(text!=null)e.textContent=String(text);return e};
const stBadge=(label,tone)=>{const e=el('span',label);e.className='st-badge';e.dataset.tone=tone;return e};
const button=(text,fn)=>{const e=el('button',text);e.type='button';e.onclick=fn;return e};
const val=(v)=>v==null?'\u2014':String(v);
const decimal=(amount,scale)=>{if(amount==null||scale==null)return '\u2014';const neg=String(amount).startsWith('-'),s=String(amount).replace(/^-/,'').padStart(scale+1,'0'),a=scale?s.slice(0,-scale)+'.'+s.slice(-scale):s;return (neg?'-':'')+a.replace(/\B(?=(\d{3})+(?!\d))(?=\d+(?:\.|$))/g,',')};
const hours=n=>n==null?'\u2014':(n/60).toFixed(2);
const nullable=v=>v.trim()||null;
const financeAccessDenied=error=>error?.status===401||error?.status===403;
export function createManagementUI({locale,localDate,api,path,project,formDialog,field,input,select,area,section,table,panel,isValid,refresh,manager,root,openDialog,closeDialog}){
 const t=managementLabels(locale),request=(method,s,data,op)=>api(method,path(project,'management/'+s),data,op?{idempotencyKey:op}:undefined);
 function showError(){if(isValid())panel.append(el('p',t.failed))}
 function moneyField(f,label,v,required=false){const x=input('text',v??'',30);x.inputMode='numeric';x.pattern='[0-9]{1,30}';return field(f,label,x,required)}
 function budgetFields(f,v={},defaultSource=''){
  const cur=field(f,t.currency,input('text',v.currency??'',3),true);cur.pattern='[A-Z]{3}';
  const scale=field(f,t.scale,input('number',v.scale??0),true);scale.min='0';scale.max='6';scale.step='1';
  return {cur,scale,amount:moneyField(f,t.amount,v.budget_minor,true),bill:moneyField(f,t.billRate,v.bill_rate_minor),cost:moneyField(f,t.costRate,v.cost_rate_minor),source:field(f,t.source,input('text',v.source??defaultSource,240),true),reason:field(f,t.reason,input('text','',500),true)}
 }
 function budgetPayload(a){return {currency:a.cur.value.toUpperCase(),scale:Number(a.scale.value),budget_minor:a.amount.value,bill_rate_minor:nullable(a.bill.value),cost_rate_minor:nullable(a.cost.value),source:a.source.value,reason:a.reason.value}}
 function budgetEditor(ph,record){formDialog(t.management+' / '+ph.name,f=>{f.append(el('p',t.currentRates));return budgetFields(f,record?.payload??{})},(a,p,op)=>request('POST','budget/'+ph.id,{expected_revision:record?.revision??0,value:budgetPayload(a)},op))}
 async function financial(mode='all',{readOnlyBudget=false}={}){
  if(!isValid())return;
  const hasBudget=mode==='all'||mode==='budget',hasAccounting=mode==='all'||mode==='financials';
  function deny(message=t.financeNote){
   if(!isValid())return;
   closeDialog?.();panel.replaceChildren(el('p',message))
  }
  panel.append(el('p',t.estimated));
  try{
   const [s,b,records]=await Promise.all([request('GET','summary'),hasBudget?request('GET','budget'):null,hasAccounting?request('GET','expense'):null]);
   if(!isValid())return;
   const money=v=>displayAmount(v,s.basis?.scale,s.basis?.currency)??t.unknown;
   if(mode!=='financials'){
   const cards=el('div');cards.className='mono-management-cards';
   for(const [title,key] of (mode==='budget'?[[t.fee,'budget_minor'],[t.logged,'logged_value_minor'],[t.cost,'estimated_labor_cost_minor']]:[[t.fee,'budget_minor'],[t.logged,'logged_value_minor'],[t.cost,'estimated_labor_cost_minor'],[t.reportedExpense,'reported_expense_minor'],[t.contribution,'estimated_contribution_minor']])){const card=el('div');card.append(el('small',title),el('strong',money(s.totals[key])));cards.append(card)}panel.append(cards,el('p',t.budgetCoverage+': '+s.coverage.budgeted+'/'+s.coverage.phases));
   }
   if(hasBudget){const g=section(panel,t.budgetTitle+' / Money Gantt');if(s.can_write&&manager())g.header.append(button(t.importContract,()=>void importEditor()));
   table(g.box,[t.phase,t.fee,t.logged,t.cost,t.planned,t.coverage,t.edit],s.phases.map(ph=>{
    const v=b.items.find(x=>x.record_id===ph.id),bar=el('div');bar.className='mono-money-cell';const line=el('div');line.className='mono-money-track';
    if(ph.fee_used_percent!=null){const fill=el('span');fill.style.width=Math.min(100,Math.max(0,ph.fee_used_percent))+'%';fill.className=ph.fee_used_percent>100?'mono-money-over':'mono-money-fill';line.append(fill)}
    bar.append(line,el('small',ph.fee_used_percent==null?t.unknown:ph.fee_used_percent+'%'));
    const phaseMoney=v=>displayAmount(v,ph.budget?.scale,ph.budget?.currency)??t.unknown;
    return [ph.name,phaseMoney(ph.budget_minor),phaseMoney(ph.logged_value_minor),phaseMoney(ph.estimated_labor_cost_minor),phaseMoney(ph.planned_labor_cost_minor),bar,s.can_write&&!readOnlyBudget?button(t.edit,()=>budgetEditor(ph,v)):t.readOnly]
   }));
   }
   if(mode==='all'||mode==='profit'){
    const performance=section(panel,performanceLabels(locale).title);
    const load=async(phaseId='',billableOnly=false,feeType='')=>{
     const params=new URLSearchParams();
     if(phaseId)params.set('phaseId',phaseId);
     if(billableOnly)params.set('billableOnly','1');
     if(feeType)params.set('feeType',feeType);
     return request('GET','performance'+(params.size?'?'+params:''))
    };
    const values=await load();if(!isValid())return;
    drawPerformance(performance.box,values,locale,table,{load,deny,isValid,localDate});
    const profit=section(panel,t.profitTitle);profit.box.append(el('p',t.estimated));table(profit.box,[t.name,t.amount],[[t.revenue,money(s.totals.reported_billed_revenue_minor)],[t.payables,money(s.totals.reported_payable_invoices_minor)],[t.profit,money(s.totals.estimated_billed_profit_minor)],[t.margin,s.totals.estimated_billed_margin_percent==null?t.unknown:s.totals.estimated_billed_margin_percent+'%']]);
   }
   if(hasAccounting){const words=accountingText[locale]??accountingText.en;const dirLabel=d=>d==='payable'?words[23]:d==='receivable'?words[24]:d;const c=section(panel,t.contract);table(c.box,[t.contract,t.name,t.direction,t.invoice,t.paid,t.currency],s.contracts.map(r=>[r.contract_code,r.counterparty_label,stBadge(dirLabel(r.direction),r.direction==='receivable'?'completed':'warning'),decimal(r.net_invoiced_minor,r.amount_scale),decimal(r.allocated_cash_minor,r.amount_scale),r.currency]));
   const settlement=el('div');settlement.style.overflowX='auto';c.box.append(settlement);
   table(settlement,[t.contract,t.direction,words[22],...words.slice(0,8),t.currency],s.contracts.map(r=>[r.contract_code,r.direction==='payable'?words[23]:words[24],...['amount','claimed','certified','retained','net_due','unbilled','outstanding','unallocated','advance_balance'].map(k=>decimal(r[k+'_minor'],r.amount_scale)),r.currency]));
   const e=section(panel,t.expense);e.box.append(el('p',t.expenseNote));
   if(records.can_write)e.header.append(button(t.add,()=>expenseEditor()));table(e.box,[t.date,t.category,t.description,t.amount,t.currency,t.status,t.edit],records.items.map(r=>{const v=r.payload;return [v.date,v.category,v.description,decimal(v.amount_minor,v.scale),v.currency,stBadge(t[v.status],v.status==='void'?'danger':'progress'),records.can_write&&v.status!=='void'?button(t.edit,()=>expenseEditor(r)):t.readOnly]}));
   const x=section(panel,t.accounting);
   drawAccountingReview({box:x.box,project,request,isValid,table,words,deny,labels:t});
   }
  }catch{deny()}
 }
 function expenseEditor(record){const v=record?.payload??{};formDialog(t.expense,f=>{f.append(el('p',t.expenseNote));const cur=field(f,t.currency,input('text',v.currency??'',3),true);cur.pattern='[A-Z]{3}';const sc=field(f,t.scale,input('number',v.scale??0),true);sc.min='0';sc.max='6';sc.step='1';return {d:field(f,t.date,input('date',v.date??''),true),category:field(f,t.category,input('text',v.category??'',100),true),desc:field(f,t.description,input('text',v.description??'',240),true),amount:moneyField(f,t.amount,v.amount_minor,true),cur,sc,hash:field(f,t.hash,input('text',v.source_sha256??'',64),true),locator:field(f,t.locator,input('text',v.source_locator??'',240),true),status:field(f,t.status,select(record?[['reported',t.reported],['void',t.void]]:[['reported',t.reported]])),reason:field(f,t.reason,input('text','',500),true)}},(a,p,op)=>request('POST','expense/'+(record?.record_id??op),{expected_revision:record?.revision??0,value:{date:a.d.value,category:a.category.value,description:a.desc.value,amount_minor:a.amount.value,currency:a.cur.value,scale:Number(a.sc.value),source_sha256:a.hash.value,source_locator:a.locator.value,status:a.status.value,reason:a.reason.value}},op))}
 async function parties(){
  panel.append(el('p',t.partyNote));
  try{const s=await request('GET','party');if(!isValid())return;const g=section(panel,t.parties);if(s.can_write)g.header.append(button(t.add,()=>partyEditor()));table(g.box,[t.role,t.name,t.contact,t.email,t.phone,t.note,t.status,t.edit],s.items.map(r=>{const v=r.payload;return [t[v.role],v.name,v.contact,v.email,v.phone,v.note,v.active?t.active:t.inactive,s.can_write?button(t.edit,()=>partyEditor(r)):t.readOnly]}));if(!s.items.length)g.box.append(el('p',t.noData))}catch{showError()}
 }
 function partyEditor(r){const v=r?.payload??{};formDialog(t.parties,f=>{const role=field(f,t.role,select([['client',t.client],['consultant',t.consultant]]));role.value=v.role??'client';const active=field(f,t.status,select([['yes',t.active],['no',t.inactive]]));active.value=v.active===false?'no':'yes';return {role,active,name:field(f,t.name,input('text',v.name??'',200),true),contact:field(f,t.contact,input('text',v.contact??'',160)),email:field(f,t.email,input('email',v.email??'',200)),phone:field(f,t.phone,input('tel',v.phone??'',80)),note:field(f,t.note,area(v.note??'',500))}},(a,p,op)=>request('POST','party/'+(r?.record_id??op),{expected_revision:r?.revision??0,value:{role:a.role.value,name:a.name.value,contact:nullable(a.contact.value),email:nullable(a.email.value),phone:nullable(a.phone.value),note:nullable(a.note.value),active:a.active.value==='yes'}},op))}
 async function importEditor(){
  const d=el('dialog');d.className='mono-contract-intake';d.append(el('h3',t.importContract),el('p',t.importNotice));const f=el('form'),file=field(f,t.pdf,input('file'));file.accept='application/pdf,.pdf';const name=field(f,t.sourceName,input('text','',240)),text=field(f,t.text,area('',26000)),status=el('p'),send=el('button',t.preview);send.type='submit';f.append(status,button(t.cancel,closeDialog),send);d.append(f);openDialog(d);
  let op=crypto.randomUUID();file.onchange=()=>{if(file.files[0])name.value=file.files[0].name;op=crypto.randomUUID()};f.addEventListener('input',()=>{if(!send.disabled)op=crypto.randomUUID()});
  const active=()=>isValid()&&d.open&&d.isConnected;
  f.onsubmit=async e=>{
   e.preventDefault();if(send.disabled||!active())return;
   send.disabled=true;
   try{
    let data;const pdf=file.files[0];
    if(pdf){
     if(pdf.size>2*1024*1024)throw Error('size');
     const bytes=new Uint8Array(await pdf.arrayBuffer());
     if(!active())return;
     let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));
     data={format:'pdf',name:name.value||pdf.name,base64:btoa(s)}
    }else data={format:'text',name:name.value,text:text.value};
    const result=await request('POST','import_preview',data,op);
    if(!active())return;
    closeDialog();reviewImport(result)
   }catch{if(active()){status.textContent=t.failed;send.disabled=false}}
  };
 }
 function reviewImport(record){
  const v=record.payload,d=el('dialog'),f=el('form'),rows=el('div'),status=el('p');d.className='mono-contract-intake';rows.className='mono-contract-rows';d.append(el('h3',t.previewTitle),el('p',v.source_name+' / SHA-256 '+v.source_sha256),f);const items=[];
  function add(x={}){const row=el('fieldset');row.append(el('legend',x.evidence?t.evidence+' '+x.source_line:t.addPhase));if(x.evidence)row.append(el('p',x.evidence));const n=field(row,t.name,input('text',x.name??'',200),true),start=field(row,t.start,input('date',x.start??'')),finish=field(row,t.finish,input('date',x.finish??'')),budgetBox=el('details');budgetBox.append(el('summary',t.reviewBudget));const use=field(budgetBox,t.reviewBudget,input('checkbox'));const fields=budgetFields(budgetBox,{currency:x.currency??'',scale:0,budget_minor:null},v.source_name+' / SHA-256 '+v.source_sha256+' / line '+(x.source_line??'-'));
   for(const i of Object.values(fields))i.required=false;
   // Extracted major amount remains an evidence hint until explicit unit/tax review.
   if(x.amount_major!=null)budgetBox.append(el('p',t.evidence+': '+x.currency+' '+x.amount_major));
   const item={row,n,start,finish,use,fields};items.push(item);row.append(budgetBox,button(t.remove,()=>{const at=items.indexOf(item);if(at>=0)items.splice(at,1);row.remove()}));rows.append(row)}
  for(const x of v.candidates)add(x);if(!v.candidates.length){rows.append(el('p',t.noCandidates));add()}
  const confirmed=field(f,t.confirm,input('checkbox'),true),submit=el('button',t.apply);submit.type='submit';f.prepend(rows,button(t.addPhase,()=>{if(items.length<40)add()}));f.append(status,button(t.cancel,closeDialog),submit);openDialog(d);let op=crypto.randomUUID();f.addEventListener('input',()=>{if(!submit.disabled)op=crypto.randomUUID()});
  f.onsubmit=async e=>{e.preventDefault();if(submit.disabled||!isValid()||!d.open||!confirmed.checked||!items.length)return;submit.disabled=true;try{const phases=items.map(x=>({name:x.n.value,start:x.start.value||null,finish:x.finish.value||null,budget:x.use.checked?budgetPayload(x.fields):null}));await request('POST','import_preview/'+record.record_id+'/apply',{source_sha256:v.source_sha256,phases,confirmed:true},op);if(!isValid()||!d.open)return;closeDialog();refresh()}catch{status.textContent=t.failed;submit.disabled=false}}
 }
 return {financial,parties,importEditor}
}
export function drawUtilization(container,items,locale,table){
 const t=managementLabels(locale);
 const ratios=[['approved','approved_project_percent',t.utilization],['planned','planned_percent',t.plannedUtil]];
 const ratioLabels=ratios.map(([,,title])=>title);
 container.append(el('h3',t.firmStaff),el('p',ratioLabels.join(' / ')));
 const pct=n=>n==null?t.unknown:n+'%';
 const graphic=el('div');graphic.className='mono-utilization-graphic';
 const chartKey=el('div');chartKey.className='mono-utilization-key';
 for(const [kind,,title] of ratios){
  const key=el('span',title);key.dataset.kind=kind;chartKey.append(key)
 }
 graphic.append(chartKey);
 const ratioNames=({en:{approved:'Approved',planned:'Planned'},ko:{approved:'승인',planned:'계획'},vi:{approved:'Đã duyệt',planned:'Kế hoạch'}})[locale]??{approved:'Approved',planned:'Planned'};
 const chartRows=items.slice(0,100);
 // Scale to the largest actual value, with the 100% reference visibly separate.
 const max=Math.max(100,...chartRows.flatMap(p=>[p.utilization?.planned_percent,p.utilization?.approved_project_percent]).filter(n=>Number.isFinite(n)));
 for(const p of chartRows){
  const row=el('div'),name=el('strong',p.name),bars=el('div');row.className='mono-utilization-row';bars.className='mono-utilization-bars';
  for(const [kind,field,title] of ratios){
   const n=p.utilization?.[field];
   const lane=el('div'),track=el('div'),value=el('span',ratioNames[kind]+': '+pct(n));value.style.minWidth='0';value.style.overflowWrap='anywhere';value.style.textAlign='right';lane.className='mono-utilization-lane';track.className='mono-utilization-track';lane.dataset.kind=kind;lane.dataset.known=String(n!=null&&Number.isFinite(n));
   const reference=el('span');reference.className='mono-utilization-reference';reference.style.left=100/max*100+'%';track.append(reference);
   if(n!=null&&Number.isFinite(n)){const fill=el('span');fill.className='mono-utilization-fill';fill.style.width=Math.max(0,n)/max*100+'%';track.append(fill)}
   lane.setAttribute('role','img');lane.setAttribute('aria-label',title+': '+pct(n));lane.append(track,value);bars.append(lane);
  }
  row.append(name,bars);graphic.append(row)
 }
 if(chartRows.length)container.append(graphic);
 if(items.length){
  const l=({en:{title:'Daily capacity and hours',person:'Employee',available:'Available',planned:'Staffed',actual:'Approved project hours',unknown:'Unknown',detail:'Recorded scope only; missing capacity is not zero.'},ko:{title:'일별 가용시간 및 공수',person:'직원',available:'가용시간',planned:'배치 공수',actual:'승인 프로젝트 공수',unknown:'미확인',detail:'조회 권한이 있는 기록만 표시합니다. 미등록 가용시간은 0이 아닙니다.'},vi:{title:'Công suất và giờ theo ngày',person:'Nhân viên',available:'Giờ khả dụng',planned:'Giờ phân bổ',actual:'Giờ dự án đã duyệt',unknown:'Chưa rõ',detail:'Chỉ dữ liệu được phép xem; thiếu công suất không phải là 0.'}})[locale]??{title:'Daily capacity and hours',person:'Employee',available:'Available',planned:'Staffed',actual:'Approved project hours',unknown:'Unknown',detail:'Recorded scope only; missing capacity is not zero.'};
  const panel=el('section'),picker=el('select'),plot=el('div'),detail=el('p',l.detail),legend=el('div');panel.className='mono-daily-utilization';plot.className='mono-daily-utilization-plot';legend.className='mono-daily-utilization-key';detail.className='rea-help';
  picker.setAttribute('aria-label',l.person);for(const p of items){const o=el('option',p.name);o.value=p.person_id;picker.append(o)}
  const fields=[['available','available_minutes'],['planned','planned_minutes'],['actual','approved_minutes']];
  for(const [kind] of fields){const key=el('span',l[kind]);key.dataset.kind=kind;legend.append(key)}
  const draw=()=>{plot.replaceChildren();const p=items.find(x=>x.person_id===picker.value);if(!p)return;const days=p.days??[],max=Math.max(60,...days.flatMap(d=>fields.map(([,field])=>d[field]).filter(n=>Number.isFinite(n)&&n>=0)));
   for(const d of days){const row=el('div'),bars=el('div');row.className='mono-daily-utilization-day';bars.className='mono-daily-utilization-bars';row.append(el('strong',d.date),bars);
    for(const [kind,key] of fields){const lane=el('div'),fill=el('span'),value=d[key],known=Number.isFinite(value)&&value>=0;lane.className='mono-daily-utilization-lane';lane.dataset.kind=kind;lane.dataset.known=String(known);const desc=l[kind]+': '+(known?hours(value):l.unknown);lane.setAttribute('aria-label',desc);lane.title=desc;lane.tabIndex=0;if(known){fill.style.width=100*value/max+'%';lane.append(fill)}lane.append(el('small',known?hours(value):l.unknown));bars.append(lane)}
    if(d.multiple_projects||d.excess_minutes>0){
     const text=locale==='ko'?['여러 프로젝트 배치','가용 초과']:locale==='vi'?['Nhiều dự án','Vượt khả dụng']:['Multiple projects','Over capacity'];
     const alert=el('small',[d.multiple_projects?text[0]:'',d.excess_minutes>0?text[1]+' +'+hours(d.excess_minutes)+' h':''].filter(Boolean).join(' · '));
     alert.className='mono-staff-conflict';alert.dataset.excess=String(d.excess_minutes>0);row.firstElementChild.append(alert)
    }
    plot.append(row)
   }
  };picker.onchange=draw;panel.append(el('h3',l.title),picker,legend,plot,detail);container.append(panel);draw()
 }
 table(container,[t.member,t.availableHours,t.plannedHours,t.approvedHours,...ratioLabels,t.coverageDays],items.map(p=>{
  const x=p.utilization??{};
  return [p.name,hours(x.available_minutes),hours(x.planned_minutes),hours(x.approved_minutes),...ratios.map(([,field])=>pct(x[field])),(x.coverage_days??0)+'/7']
 }));
}

// Graphic contract from observed Monograph Fee/Hours modes. Independent
// calculation uses only the project's authorized canonical recorded facts.
function performanceLabels(locale){
 const en={title:'Cumulative amounts',fee:'Fee',hours:'Hours',staffed:'Staffed',logged:'Approved time',invoiced:'Net reported invoices',budget:'Project fee reference',scenario:'Illustrative fee plan',scenarioAvailable:'Illustrative fee plan spreads each phase budget evenly over its inclusive forecast calendar days. It is not an approved baseline or a dated staffing plan.',scenarioUnavailable:'Illustrative fee plan unavailable: every phase needs a budget in the same currency and valid start/end dates.',period:'Month',unknown:'Unknown',noMatch:'No matching records',unavailable:'No recorded period data',range:'Date range exceeds the 120-month chart limit.',note:'Recorded cumulative values at current declared blended rates. No approved time-phased fee or planned-hours series is available. This is not accounting profit.',noBasis:'Fee basis is unavailable; view Hours.',legend:'Toggle a series',total:'Cumulative monthly records',hour:'h'};
 const ko={title:'\uB204\uC801 \uC2E4\uC801',fee:'\uAE08\uC561',hours:'\uACF5\uC218',staffed:'\uBC30\uCE58',logged:'\uC2B9\uC778 \uACF5\uC218',invoiced:'\uBCF4\uACE0 \uC21C\uCCAD\uAD6C\uC561',budget:'\uD504\uB85C\uC81D\uD2B8 \uC6A9\uC5ED\uBE44 \uAE30\uC900',scenario:'예시 계획 용역비',scenarioAvailable:'각 단계의 용역비를 예상 시작일부터 종료일까지 달력일 기준으로 균등 배분한 예시입니다. 승인된 기준 공정 또는 인력 배치계획이 아닙니다.',scenarioUnavailable:'예시 계획 용역비를 표시하려면 모든 단계에 동일 통화의 예산과 유효한 시작일·종료일이 필요합니다.',period:'\uC6D4',unknown:'\uBBF8\uD655\uC778',noMatch:'일치하는 기록 없음',unavailable:'\uAE30\uB85D\uB41C \uAE30\uAC04 \uC790\uB8CC \uC5C6\uC74C',range:'120\uAC1C\uC6D4 \uCC28\uD2B8 \uD55C\uB3C4\uB97C \uCD08\uACFC\uD588\uC2B5\uB2C8\uB2E4.',note:'\uD604\uC7AC \uB4F1\uB85D \uB2E8\uAC00\uB97C \uC801\uC6A9\uD55C \uB204\uC801 \uAE30\uB85D\uC785\uB2C8\uB2E4. 승인된 시기별 계획 용역비·공수 곡선은 미지원입니다. \uD68C\uACC4 \uC774\uC775\uC774 \uC544\uB2D9\uB2C8\uB2E4.',noBasis:'\uAE08\uC561 \uAE30\uC900 \uBBF8\uD655\uC778. \uACF5\uC218\uB97C \uC870\uD68C\uD558\uC138\uC694.',legend:'\uACC4\uC5F4 \uD45C\uC2DC \uC804\uD658',total:'\uC6D4\uBCC4 \uB204\uC801 \uAE30\uB85D',hour:'h'};
 const vi={title:'Luy ke',fee:'Phi',hours:'Gio cong',staffed:'Phan bo',logged:'Gio da duyet',invoiced:'Hoa don rong da bao cao',budget:'Muc phi tham chieu',scenario:'Ke hoach phi minh hoa',scenarioAvailable:'Phan bo deu ngan sach tung giai doan theo ngay lich, gom ca ngay dau va cuoi. Khong phai ke hoach co so da duyet hay lich nhan su.',scenarioUnavailable:'Can ngan sach cung tien te va ngay bat dau/ket thuc hop le cho moi giai doan.',period:'Thang',unknown:'Chua ro',noMatch:'Không có bản ghi khớp',unavailable:'Chua co du lieu theo ky',range:'Vuot qua gioi han 120 thang.',note:'Gia tri luy ke theo don gia da khai bao hien tai. Chua co ke hoach phi/gio theo thoi gian da duyet. Khong phai loi nhuan ke toan.',noBasis:'Chua co co so tien te; xem gio cong.',legend:'An/hien duong',total:'So lieu luy ke theo thang',hour:'h'};
 return locale==='ko'?ko:locale==='vi'?vi:en
}
export function drawPerformance(container,data,locale,table,{load,deny,isValid=()=>true,localDate}={}){
 const l=performanceLabels(locale),wrapper=el('div'),controls=el('div'),legend=el('div'),view=el('div'),detail=el('p'),numbers=el('div'),note=el('p',l.note);
 wrapper.className='mono-performance';controls.className='mono-performance-controls';legend.className='mono-performance-legend';view.className='mono-performance-plot';detail.className='mono-performance-detail';detail.setAttribute('aria-live','polite');numbers.className='mono-performance-numbers';note.className='rea-help';
 const extra=({en:{plan:'Illustrative planned hours',planReady:'Saved team hours spread evenly across forecast calendar days. This is not an approved dated plan.',planMissing:'Planned-hours curve unavailable: every phase needs a current saved team allocation and valid forecast dates.',exclude:'Exclude non-billable projects',excluded:'This project is currently declared non-billable and is excluded from this view.',unclassified:'Project billing classification unknown; records remain visible.',scope:'Filter uses the current project declaration, not individual time-entry billing or invoice status.'},ko:{plan:'예시 계획 공수',planReady:'저장된 팀 계획 공수를 예상 일정의 달력일에 균등 배분한 예시입니다. 승인된 일자별 계획이 아닙니다.',planMissing:'모든 단계의 최신 팀 배분과 유효한 예상 일정이 필요합니다.',exclude:'비청구 분류 프로젝트 제외',excluded:'현재 비청구로 분류된 프로젝트를 이 화면에서 제외했습니다.',unclassified:'청구 분류 미확인: 기록은 계속 표시합니다.',scope:'현재 프로젝트 분류에 따른 필터이며 개별 공수의 청구 또는 실제 송장 상태가 아닙니다.'},vi:{plan:'Giờ kế hoạch minh họa',planReady:'Giờ nhóm đã lưu được phân đều theo ngày dự kiến; không phải kế hoạch theo ngày đã duyệt.',planMissing:'Cần phân bổ nhóm hiện hành và ngày dự kiến hợp lệ cho mọi giai đoạn.',exclude:'Loại dự án không tính phí',excluded:'Dự án hiện được phân loại không tính phí và đã loại khỏi biểu đồ.',unclassified:'Chưa rõ phân loại; vẫn hiển thị bản ghi.',scope:'Lọc theo phân loại dự án hiện tại, không theo hóa đơn hoặc từng bản ghi giờ.'}})[locale]??{};
 l.plan=extra.plan;let mode='fee',exclude=false;
 const selected=new Set(['staffed','logged','invoiced','budget','scenario','plan']);
 const fee=button(l.fee,()=>{mode='fee';draw()}),hoursButton=button(l.hours,()=>{mode='hours';draw()});controls.append(fee,hoursButton);controls.setAttribute('role','group');controls.setAttribute('aria-label',l.title);
 const scenarioNote=el('p',data.fee_scenario?.available?l.scenarioAvailable:l.scenarioUnavailable);scenarioNote.className='rea-help';
 const planNote=el('p',data.hours_scenario?.available?extra.planReady:extra.planMissing);planNote.className='rea-help';
 const filter=el('label'),check=el('input'),filterText=el('span',extra.exclude);check.type='checkbox';check.setAttribute('aria-label',extra.exclude);filter.className='mono-performance-filter';filter.append(check,filterText);controls.append(filter);
 const filterNote=el('p',extra.scope);filterNote.className='rea-help';check.onchange=()=>{exclude=check.checked;draw()};
 const guidance=el('details'),guidanceLabel=el('summary',locale==='ko'?'데이터 기준 및 한계':locale==='vi'?'Cơ sở và giới hạn dữ liệu':'Data basis and limitations');guidance.className='mono-performance-guidance';guidance.append(guidanceLabel,filterNote,note,scenarioNote,planNote);guidance.open=true;
 const words=({
  ko:['전체 단계','시작 월','종료 월','전체 승인 공수','청구 대상 승인 공수만','월별 CSV','시작 월이 종료 월보다 늦습니다.','청구 분류 미확인 공수 제외(선택 단계 전체)','프로젝트 청구액은 개별 단계로 나누지 않습니다.','조회 범위 이전 실적을 누적값에 포함합니다.','자료가 변경되어 다시 표시했습니다. 내보내기 전에 확인하세요.','단계','공수 범위','계열을 선택하세요.'],
  vi:['Tất cả giai đoạn','Từ tháng','Đến tháng','Tất cả giờ đã duyệt','Chỉ giờ tính phí đã duyệt','CSV theo tháng','Tháng bắt đầu sau tháng kết thúc.','Giờ chưa phân loại đã loại (toàn giai đoạn)','Không phân bổ hóa đơn dự án cho từng giai đoạn.','Số lũy kế bao gồm thời gian trước kỳ đã chọn.','Dữ liệu đã thay đổi. Kiểm tra trước khi xuất lại.','Giai đoạn','Phạm vi giờ','Hãy chọn chuỗi dữ liệu.'],
  en:['All phases','From month','Through month','All approved hours','Billable approved hours only','Monthly CSV','Start month is after the end month.','Unclassified hours excluded (full selection)','Project invoices are not split across phases.','Cumulative amounts include earlier months.','Data changed. Review the refreshed values before exporting.','Phase','Approved hours scope','Select a series.']
 })[locale]??[];
 const [all,fromLabel,toLabel,any,billable,download,invalid,excluded,phaseNote,rangeNote,changed,phaseLabel,billLabel,noSeries]=words;
 const form=el('div'),notice=el('p');form.className='mono-performance-range';notice.className='rea-help';notice.setAttribute('role','status');
 function choice(name,items){
  const x=el('select'),label=el('label',name);
  for(const [key,text] of items)x.add(new Option(text,key));
  x.setAttribute('aria-label',name);label.append(x);form.append(label);return x
 }
 const phase=choice(phaseLabel,[['',all],...(data.phases??[]).map(p=>[p.id,p.name])]);
 const scope=choice(billLabel,[['all',any],['billable',billable]]);
 const feeWords={
  en:['Fee type','All fee types','Fixed fee','Hourly fee','No results. Try adjusting the filters.','Fee classification unavailable.','Planned completion','Today'],
  ko:['요금 유형','모든 요금 유형','정액','시간제','결과가 없습니다. 필터를 조정해 주세요.','요금 유형을 확인할 수 없습니다.','완료 예정일','오늘'],
  vi:['Loại phí','Tất cả loại phí','Phí cố định','Phí theo giờ','Không có kết quả. Hãy điều chỉnh bộ lọc.','Chưa xác định loại phí.','Dự kiến hoàn thành','Hôm nay']
 };
 const [typeLabel,allTypes,fixed,hourly,none,unclassified,completion,today]=feeWords[locale]??feeWords.en;
 const type=choice(typeLabel,[['',allTypes],['fixed',fixed],['hourly',hourly]]);
 type.value=data.fee_type??'';
 const timeline=()=>data.fee_filter_status==='no_match'?(data.context_months??[]).map(month=>({month})):(data.points??[]);
 const from=choice(fromLabel,[]),to=choice(toLabel,[]);
 const csv=button(download,()=>void refreshData(true));form.append(csv);
 if(!load){phase.parentElement.hidden=scope.parentElement.hidden=type.parentElement.hidden=csv.hidden=true}
 function months(){
  for(const x of [from,to]){
   const previous=x.value;
   x.replaceChildren(new Option('—',''),...timeline().map(p=>new Option(p.month,p.month)));
   if([...x.options].some(o=>o.value===previous))x.value=previous;
  }
 }
 months();from.onchange=to.onchange=()=>draw();
 phase.onchange=scope.onchange=type.onchange=()=>void refreshData(false);
 const cell=v=>'"'+String(v).replace(/^[\s\u0000-\u001f]*[=+@-]/u,x=>"'"+x).replaceAll('"','""')+'"';
 let generation=0,output=null,pending=false;
 async function refreshData(save){
  if(!load||!isValid()||!wrapper.isConnected||save&&(!output||pending))return;
  const id=++generation,phaseId=phase.value,only=scope.value==='billable',feeType=type.value,snapshot=output;
  pending=true;csv.disabled=true;notice.textContent='';wrapper.setAttribute('aria-busy','true');
  if(!save)draw();
  try{
   const fresh=await load(phaseId,only,feeType);
   if(id!==generation||!isValid()||!wrapper.isConnected)return;
   if((fresh.phase_id??'')!==phaseId||Boolean(fresh.billable_only)!==only||(fresh.fee_type??'')!==feeType)throw Error('Report scope changed');
   pending=false;
   const same=JSON.stringify(fresh)===JSON.stringify(data);
   data=fresh;months();draw();
   if(save&&!same){notice.textContent=changed;return}
   if(save&&output&&snapshot===output){
    const url=URL.createObjectURL(new Blob(['\uFEFF',output],{type:'text/csv;charset=utf-8'})),a=el('a');
    a.href=url;a.download='DICE-performance-'+mode+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
   }
  }catch(error){
   if(!isValid()||!wrapper.isConnected||id!==generation&&!financeAccessDenied(error))return;
   output=null;wrapper.remove();deny?.()
  }finally{if(id===generation)wrapper.removeAttribute('aria-busy')}
 }
 wrapper.append(controls,form,notice,legend,view,detail,numbers,guidance);container.append(wrapper);
 const sv=(tag,attrs,text)=>{const e=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs??{}))e.setAttribute(k,String(v));if(text!=null)e.textContent=text;return e};
 const colors={staffed:'#536174',logged:'#c38b14',invoiced:'#00869b',budget:'#596273',scenario:'#6366a8',plan:'#6366a8'};
 const val=(v,m)=>v==null?l.unknown:m==='hours'?(()=>{const n=BigInt(v),hundredths=((n<0n?-n:n)*100n+30n)/60n;return (n<0n?'-':'')+(hundredths/100n).toString()+'.'+(hundredths%100n).toString().padStart(2,'0')+' '+l.hour})():displayAmount(v,data.basis?.scale,data.basis?.currency)??l.unknown;
 function calendarMarkers(chart,points,x){
  // The x-axis is monthly. Keep exact dates in text without claiming day-level geometry.
  for(const [key,label,date] of [['completion',completion,data.planned_completion],['today',today,localDate]]){
   const i=points.findIndex(p=>p.month===date?.slice(0,7));
   if(i<0)continue;
   const marker=sv('line',{x1:x(i),x2:x(i),y1:22,y2:244,stroke:'currentColor','stroke-dasharray':'3 5','pointer-events':'none','data-calendar':key});
   marker.append(sv('title',{},label+' '+date));chart.append(marker);
   legend.append(el('span',label+' '+date));
  }
 }
 function draw(){
  const noMatch=data.fee_filter_status==='no_match';
  const hideNotes=pending||noMatch||data.fee_filter_status==='unclassified';
  scenarioNote.hidden=hideNotes||mode!=='fee';planNote.hidden=hideNotes||mode!=='hours';
  wrapper.dataset.mode=mode;wrapper.dataset.excludeNonbillable=String(exclude);fee.setAttribute('aria-pressed',String(mode==='fee'));hoursButton.setAttribute('aria-pressed',String(mode==='hours'));view.replaceChildren();legend.replaceChildren();numbers.replaceChildren();detail.textContent='';
  output=null;csv.disabled=true;notice.textContent='';
  if(pending)return;
  if(from.value&&to.value&&from.value>to.value){notice.textContent=invalid;return}
  scenarioNote.textContent=data.fee_scenario?.available?l.scenarioAvailable:l.scenarioUnavailable;
  planNote.textContent=data.hours_scenario?.available?extra.planReady:extra.planMissing;
  notice.textContent=[from.value?rangeNote:'',phase.value?phaseNote:'',data.billable_only&&BigInt(data.unclassified_minutes??0)>0n?excluded+' · '+val(data.unclassified_minutes,'hours'):''].filter(Boolean).join(' ');
  filterNote.textContent=extra.scope+(exclude&&data.project_charge_class==='unknown'?' '+extra.unclassified:'');
  if(exclude&&data.project_charge_class==='nonbillable'){view.append(el('p',extra.excluded));return}
  if(data.fee_filter_status==='unclassified'){view.append(el('p',unclassified));return}
  const points=timeline().filter(p=>(!from.value||p.month>=from.value)&&(!to.value||p.month<=to.value));
  if(!points.length){view.append(el('p',data.status==='range_exceeds_bound'?l.range:l.unavailable));return}
  const defs=mode==='fee'?[['staffed','staffed_minor'],['logged','logged_minor'],['invoiced','invoiced_minor'],['budget','budget_minor'],['scenario','scenario_fee_minor']]:[['staffed','staffed_minutes'],['logged','logged_minutes'],['plan','scenario_hours_minutes']];
  const series=defs.map(([id,key])=>({id,key,values:id==='budget'?points.map(()=>data.budget_minor):points.map(p=>p[key]),label:l[id]}));
  for(const r of series){const b=button('',()=>{selected.has(r.id)?selected.delete(r.id):selected.add(r.id);draw();legend.querySelector('[data-series='+r.id+']')?.focus({preventScroll:true})});b.dataset.series=r.id;b.setAttribute('aria-pressed',String(selected.has(r.id)));b.disabled=noMatch||r.values.every(x=>x==null);const mark=el('span');mark.style.setProperty('--series-color',colors[r.id]);mark.className='mono-performance-key';b.append(mark,el('span',r.label+(b.disabled&&!noMatch?' / '+l.unknown:'')));legend.append(b)}
  if(noMatch){
   // Keep the scoped calendar and legend. Only the observed Hours projection has empty rows.
   const chart=sv('svg',{viewBox:'0 0 960 284',role:'img','aria-label':none});
   chart.classList.add('mono-performance-svg');
   const x=i=>points.length===1?435:20+830*i/(points.length-1);
   const rows=mode==='hours'?5:1;
   for(let i=0;i<=rows;i++){
    const y=244-210*i/rows;
    chart.append(sv('line',{x1:20,x2:850,y1:y,y2:y,class:'mono-performance-grid'}));
    if(mode==='hours')chart.append(sv('text',{x:860,y:y+4,class:'mono-performance-axis'},i*20+' '+l.hour));
   }
   let intervals=Math.min(6,points.length-1);
   while(intervals>1){
    const indices=Array.from({length:intervals+1},(_,i)=>Math.round(i*(points.length-1)/intervals));
    if(indices.every((v,i)=>!i||x(v)-x(indices[i-1])>=(i===1||i===intervals?116:78)))break;
    intervals--;
   }
   for(let tick=0;tick<=intervals;tick++){
    const i=intervals?Math.round(tick*(points.length-1)/intervals):0;
    const anchor=points.length===1?'middle':i===0?'start':i===points.length-1?'end':'middle';
    chart.append(sv('text',{x:x(i),y:267,'text-anchor':anchor,class:'mono-performance-axis'},points[i].month));
   }
   calendarMarkers(chart,points,x);
   chart.append(sv('text',{x:435,y:145,'text-anchor':'middle',fill:'currentColor'},none));
   view.append(chart);notice.textContent=none;
   if(mode==='hours'&&data.fee_type==='hourly'&&data.empty_hours_context===true){
    numbers.append(el('h3',l.total));
    table(numbers,[l.period,l.plan,l.staffed,l.logged],points.map(p=>[p.month,l.noMatch,l.noMatch,l.noMatch]));
   }
   return
  }
  if(mode==='fee'&&!data.basis){view.append(el('p',l.noBasis));return}
  const visible=series.filter(r=>selected.has(r.id)&&r.values.some(x=>x!=null));
  if(!visible.length){view.append(el('p',noSeries));return}
  const values=visible.flatMap(r=>r.values.filter(x=>x!=null).map(BigInt));
  let lo=0n,hi=0n;for(const v of values){if(v<lo)lo=v;if(v>hi)hi=v}if(hi===lo)hi=mode==='hours'?60n:1n;
  const w=960,h=284,left=20,right=850,top=20,bottom=244,span=hi-lo,x=i=>points.length===1?(left+right)/2:left+(right-left)*i/(points.length-1),y=n=>bottom-Number((BigInt(n)-lo)*1000000n/span)/1000000*(bottom-top);
  const chart=sv('svg',{viewBox:'0 0 '+w+' '+h,role:'img','aria-label':l.title+' / '+(mode==='fee'?l.fee:l.hours)});
  chart.classList.add('mono-performance-svg');
  // Deduplicate compact labels and respect the minor-unit precision of small totals.
  const divisor=mode==='hours'?60:10**data.basis.scale;
  const fmt=new Intl.NumberFormat(locale,{notation:'compact',maximumFractionDigits:hi-lo<BigInt(divisor)*4n?2:1});
  const axis=n=>fmt.format(Number(n)/divisor)+(mode==='hours'?' h':' '+data.basis.currency);
  const ticks=Number(span<4n?span:4n),labels=new Set();
  for(let i=0;i<=ticks;i++){
   const n=lo+span*BigInt(i)/BigInt(ticks),label=axis(n);
   if(labels.has(label))continue;
   labels.add(label);
   const yy=y(n);
   chart.append(sv('line',{x1:left,x2:right,y1:yy,y2:yy,class:'mono-performance-grid'}),sv('text',{x:right+9,y:yy+4,class:'mono-performance-axis'},label))
  }
  // Include both endpoints without squeezing a final month next to the prior label.
  // Round to actual month positions before checking the end-anchored labels.
  let intervals=Math.min(8,points.length-1);
  while(intervals>1){
   const indices=Array.from({length:intervals+1},(_,i)=>Math.round(i*(points.length-1)/intervals));
   if(indices.every((v,i)=>!i||x(v)-x(indices[i-1])>=(i===1||i===intervals?116:78)))break;
   intervals--;
  }
  for(let tick=0;tick<=intervals;tick++){
   const i=intervals?Math.round(tick*(points.length-1)/intervals):0;
   chart.append(sv('text',{x:x(i),y:bottom+21,'text-anchor':points.length===1?'middle':i===0?'start':i===points.length-1?'end':'middle',class:'mono-performance-axis'},points[i].month))
  }
  // Resolve all visible series at the same month, including gaps and zeroes.
  const monthDetail=i=>[points[i].month,...visible.map(r=>r.label+': '+val(r.values[i],mode))].join(' / ');
  const showMonth=i=>{const message=monthDetail(i);if(detail.textContent!==message)detail.textContent=message};
  function inspectLine(e){
   const transform=chart.getScreenCTM();if(!transform)return;
   const cursor=new DOMPoint(e.clientX,e.clientY).matrixTransform(transform.inverse());
   const i=Math.round((cursor.x-left)*(points.length-1)/(right-left));
   if(Number.isFinite(i))showMonth(Math.max(0,Math.min(i,points.length-1)))
  }
  const references=sv('g',{});chart.append(references);
  for(const r of visible){
   let path='',start=true;
   for(const [i,v] of r.values.entries()){if(v==null){start=true;continue}path+=(start?'M':' L')+x(i)+' '+y(v);start=false}
   if(r.id==='budget'&&points.length===1&&r.values[0]!=null)path='M'+left+' '+y(r.values[0])+' L'+right+' '+y(r.values[0]);
   const curve=sv('path',{d:path,fill:'none',stroke:colors[r.id],'stroke-width':r.id==='budget'?1.6:2.5,'stroke-linejoin':'round','vector-effect':'non-scaling-stroke','data-series':r.id,...(['budget','scenario','plan'].includes(r.id)?{'stroke-dasharray':r.id==='budget'?'6 4':'3 5'}:{})});
   curve.addEventListener('pointermove',inspectLine);
   const layer=r.id==='budget'?references:chart;layer.append(curve);
   if(r.id==='budget'){
    // The reference is dashed. Keep its gaps and one-month spans interactive.
    const hit=sv('path',{d:path,fill:'none',stroke:'transparent','stroke-width':10,'vector-effect':'non-scaling-stroke','aria-hidden':'true'});
    hit.addEventListener('pointermove',inspectLine);
    hit.addEventListener('pointerdown',inspectLine);
    layer.append(hit);
   }
   const markers=[];
   for(const [i,v] of r.values.entries()){
    if(v==null)continue;
    const budget=r.id==='budget';
    const point=sv('circle',{cx:x(i),cy:y(v),r:budget?5:3.5,fill:budget?'transparent':colors[r.id],'data-month':points[i].month,'data-series':r.id,tabindex:markers.length?-1:0,'aria-label':r.label+' / '+monthDetail(i),'aria-keyshortcuts':'ArrowLeft ArrowRight Home End'});
    point.append(sv('title',{},monthDetail(i)));
    point.addEventListener('pointerenter',()=>showMonth(i));
    point.addEventListener('focus',()=>{for(const node of markers)node.setAttribute('tabindex',node===point?'0':'-1');showMonth(i)});
    point.addEventListener('keydown',e=>{
     const index=markers.indexOf(point),last=markers.length-1;
     const target=({ArrowLeft:Math.max(index-1,0),ArrowRight:Math.min(index+1,last),Home:0,End:last})[e.key];
     if(!Number.isInteger(target))return;
     e.preventDefault();markers[target].focus()
    });
    markers.push(point);
    layer.append(point)
   }
  }
  calendarMarkers(chart,points,x);
  view.append(chart);
  const headers=[l.period,...visible.map(r=>r.label)];
  const rows=points.map((p,i)=>[p.month,...visible.map(r=>val(r.values[i],mode))]);
  numbers.append(el('h3',l.total));table(numbers,headers,rows);
  const scopeTitle=phase.selectedOptions[0]?.textContent??all;
  const feeScope=type.value?[type.value==='fixed'?fixed:hourly]:[];
  const prefix=[scopeTitle,data.billable_only?billable:any,...feeScope,l.total];
  output=[[phaseLabel,billLabel,...(type.value?[typeLabel]:[]),l.title,...headers],...rows.map(r=>[...prefix,...r])].map(row=>row.map(cell).join(',')).join('\r\n')+'\r\n';
  csv.disabled=!load;
 }
 draw()
}

// DICE review CSV. All comparisons run in memory, with no upload or posting.
function accountingRows(csv,projectId){
 const invalid=()=>{throw new Error('Invalid accounting CSV')};
 if(!projectId||typeof csv!=='string'||csv.length>8388608||csv.includes('\0')||csv.includes('\uFFFD'))invalid();
 const rows=[];let row=[],cell='',quoted=false,closed=false;
 function push(){
  if(row.length>=32||cell.length>4096)invalid();
  row.push(cell);cell='';closed=false
 }
 function end(){push();if(rows.length>=5001)invalid();rows.push(row);row=[]}
 for(let i=csv.charCodeAt(0)===65279?1:0;i<csv.length;i++){
  const ch=csv[i];
  if(quoted){
   if(ch!=='"')cell+=ch;
   else if(csv[i+1]==='"'){cell+='"';i++}
   else{quoted=false;closed=true}
  }else if(ch===',')push();
  else if(ch==='\n'||ch==='\r'){end();if(ch==='\r'&&csv[i+1]==='\n')i++}
  else if(closed)invalid();
  else if(ch==='"'){if(cell)invalid();quoted=true}
  else cell+=ch;
  if(cell.length>4096)invalid()
 }
 if(quoted)invalid();if(row.length||cell||closed)end();
 const header=rows.shift(),fields='kind record_id contract_code direction date amount_minor currency scale tax_basis source_sha256 source_locator status parent_id second_parent_id revision project_id contract_id reference_code'.split(' ');
 if(!header||header.length!==fields.length||fields.some(k=>!header.includes(k)))invalid();
 const result=new Map();
 for(const values of rows){
  if(values.length!==fields.length)invalid();
  const x=Object.fromEntries(header.map((k,i)=>[k,values[i]]));
  if(x.project_id!==projectId||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(x.record_id)||!/^(0|[1-9]\d{0,29})$/.test(x.amount_minor)||!/^[0-6]$/.test(x.scale)||!/^[A-Z]{3}$/.test(x.currency)||!['receivable','payable'].includes(x.direction)||!x.kind||result.has(x.record_id))invalid();
  result.set(x.record_id,x)
 }
 return result
}
export function reconcileAccounting(snapshot,file,projectId){
 const source=accountingRows(snapshot,projectId),other=accountingRows(file,projectId);
 const differences=[];let matched=0;
 for(const id of new Set([...source.keys(),...other.keys()])){
  const a=source.get(id),b=other.get(id);
  const changes=!a?['only_file']:!b?['only_dice']:Object.keys(a).filter(k=>a[k]!==b[k]);
  if(!changes.length){matched++;continue}
  const comparable=a&&b&&['currency','scale','tax_basis','direction','kind','contract_id'].every(k=>a[k]===b[k]);
  differences.push({id,changes,dice_minor:a?.amount_minor??null,file_minor:b?.amount_minor??null,
   delta_minor:comparable?String(BigInt(b.amount_minor)-BigInt(a.amount_minor)):null})
 }
 return {project_id:projectId,source_records:source.size,file_records:other.size,matched,differences,status:'review_only',posted:false}
}
const accountingText={
 ko:['기성 청구','기성 인정','유보 잔액','순기성','미청구','미결제','미배분 현금','미정산 선급금','회계 CSV 대조','DICE 양식의 UTF-8 CSV를 선택하세요. 최대 8 MiB, 5,000행. 파일은 이 기기에서만 읽습니다.','일치','차이','검토 기록 저장','항목 ID','차이 항목','파일','차액 (파일 − DICE, 최소 단위)','양식, 중복 ID, 프로젝트와 금액을 확인하세요.','원장에 변경이 있습니다. 다시 대조하세요.','파일에만 있음','DICE에만 있음','대조 결과 지우기','계약액','지급','수금'],
 vi:['Đề nghị','Nghiệm thu','Giữ lại','Giá trị ròng','Chưa lập hóa đơn','Chưa thanh toán','Chưa phân bổ','Tạm ứng còn lại','Đối chiếu CSV','Chọn CSV UTF-8 theo mẫu DICE. Tối đa 8 MiB và 5.000 dòng. Tệp chỉ được đọc trên thiết bị này.','Khớp','Chênh lệch','Lưu kết quả','ID','Trường khác','Tệp','Tệp − DICE (đơn vị nhỏ nhất)','Kiểm tra mẫu, ID trùng, dự án và số tiền.','Sổ đã thay đổi. Vui lòng đối chiếu lại.','Chỉ trong tệp','Chỉ trong DICE','Xóa kết quả','Giá trị hợp đồng','Phải trả','Phải thu'],
 en:['Claimed','Certified','Retained','Net due','Unbilled','Outstanding','Unallocated cash','Open advance','Reconcile CSV','Select a UTF-8 DICE review CSV. Up to 8 MiB and 5,000 records. Read on this device only.','Matched','Differences','Save review','Record ID','Changed fields','File','File − DICE (minor units)','Check format, duplicate IDs, project and amounts.','Ledger changed. Compare again.','File only','DICE only','Clear results','Contract value','Payable','Receivable']
};
function drawAccountingReview({box,project,request,isValid,table,words,deny,labels}){
 const chooser=el('input'),status=el('p'),output=el('div');
 chooser.type='file';chooser.accept='.csv,text/csv';chooser.setAttribute('aria-label',words[8]);status.setAttribute('role','status');
 output.className='dice-reconcile-output';
 let run=0;
 const viewActive=()=>isValid()&&box.isConnected;
 function clear(){run++;chooser.value='';output.replaceChildren();status.textContent=''}
 const hash=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
 async function current(active){
  if(!active())return;
  try{
   const {csv}=await request('GET','export');
   if(typeof csv!=='string')throw Error('Invalid accounting export');
   if(active())return csv;
  }catch(error){
   // A denial applies to the whole finance view, even if the file selection changed.
   if(viewActive()&&(active()||financeAccessDenied(error)||error?.status===404))deny(labels.failed);
  }
 }
 const download=button(labels.download,async()=>{
  if(download.disabled||!viewActive())return;
  download.disabled=true;
  try{
   const data=await current(viewActive);if(data==null||!viewActive())return;
   const url=URL.createObjectURL(new Blob(['\uFEFF',data],{type:'text/csv;charset=utf-8'})),a=el('a');
   a.href=url;a.download='DICE-accounting-review-'+project.code.replace(/[^a-z0-9_-]/gi,'_')+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
  }catch{if(viewActive())deny(labels.failed)}
  finally{if(viewActive())download.disabled=false}
 });
 chooser.onchange=async()=>{
  if(!viewActive())return;
  const file=chooser.files[0];clear();if(!file)return;
  const ticket=run,active=()=>ticket===run&&viewActive();
  try{
   if(file.size>8388608)throw Error();
   const bytes=await file.arrayBuffer(),csv=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
   if(!active())return;
   const data=await current(active);if(data==null||!active())return;
   const result=reconcileAccounting(data,csv,project.id);
   const [file_sha256,ledger_sha256]=await Promise.all([hash(bytes),hash(new TextEncoder().encode(data))]);
   if(!active())return;
   const record={...result,file_sha256,ledger_sha256,reviewed_at:new Date().toISOString()};
   status.textContent=words[10]+' '+result.matched+' · '+words[11]+' '+result.differences.length;
   const save=button(words[12],async()=>{
    if(save.disabled||!active())return;
    save.disabled=true;
    try{
     const fresh=await current(active);if(fresh==null||!active())return;
     if(fresh!==data){clear();status.textContent=words[18];return}
     const url=URL.createObjectURL(new Blob([JSON.stringify(record,null,2)],{type:'application/json'})),a=el('a');
     a.href=url;a.download='DICE-review-'+project.id+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1500)
    }catch{if(active())clear()}
    finally{if(active())save.disabled=false}
   });
   output.append(save,button(words[21],clear));
   if(result.differences.length){
    const list=el('div');list.style.overflow='auto';list.style.maxHeight='22rem';output.append(list);
    table(list,[words[13],words[14],'DICE',words[15],words[16]],result.differences.slice(0,100).map(r=>[r.id,r.changes.map(k=>k==='only_file'?words[19]:k==='only_dice'?words[20]:k).join(', '),r.dice_minor??'—',r.file_minor??'—',r.delta_minor??'—']));
    if(result.differences.length>100)output.append(el('small','1–100 / '+result.differences.length))
   }
  }catch{if(active())status.textContent=words[17]}
 };
 box.append(el('p',labels.exportNotice),download,el('h4',words[8]),el('p',words[9]),chooser,status,output)
}
