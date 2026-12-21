// Admin UI localization; same preference key as the messenger. User data stays literal.
const adminTranslations=Object.freeze({
 "Feedback Center":["Feedback Center","Trung tâm góp ý"], "Feedback management":["제보 관리","Quản lý góp ý"],
 ...{"Review a contract":["\uacc4\uc57d\uc11c \uac80\ud1a0","Xem x\u00e9t h\u1ee3p \u0111\u1ed3ng"],"Create the project, then review its contract with finance permission.":["\ud504\ub85c\uc81d\ud2b8 \ub4f1\ub85d \ud6c4 \uc7ac\ubb34 \uad8c\ud55c\uc744 \ud1b5\ud574 \uacc4\uc57d\uc11c\ub97c \uac80\ud1a0\ud569\ub2c8\ub2e4.","T\u1ea1o d\u1ef1 \u00e1n, sau \u0111\u00f3 xem x\u00e9t h\u1ee3p \u0111\u1ed3ng khi c\u00f3 quy\u1ec1n t\u00e0i ch\u00ednh."],"Select a template during registration.":["\ub4f1\ub85d \ub2e8\uacc4\uc5d0\uc11c \ud15c\ud50c\ub9bf\uc744 \uc120\ud0dd\ud569\ub2c8\ub2e4.","Ch\u1ecdn m\u1eabu khi \u0111\u0103ng k\u00fd."],"Project color":["\ud504\ub85c\uc81d\ud2b8 \uc0c9\uc0c1","M\u00e0u d\u1ef1 \u00e1n"],"Start date":["\ucc29\uc218\uc77c","Ng\u00e0y b\u1eaft \u0111\u1ea7u"],"Project category":["\ud504\ub85c\uc81d\ud2b8 \ubd84\ub958","Ph\u00e2n lo\u1ea1i d\u1ef1 \u00e1n"],"Billable":["\uccad\uad6c \uac00\ub2a5","C\u00f3 th\u1ec3 t\u00ednh ph\u00ed"],"Client contact":["\ubc1c\uc8fc\ucc98 \ub2f4\ub2f9\uc790","Li\u00ean h\u1ec7 kh\u00e1ch h\u00e0ng"],"Client":["\ubc1c\uc8fc\ucc98","Kh\u00e1ch h\u00e0ng"],"Project template":["\ud504\ub85c\uc81d\ud2b8 \ud15c\ud50c\ub9bf","M\u1eabu d\u1ef1 \u00e1n"],"Unspecified":["\ubbf8\uc9c0\uc815","Ch\u01b0a x\u00e1c \u0111\u1ecbnh"],"Non-billable":["\ube44\uccad\uad6c","Kh\u00f4ng t\u00ednh ph\u00ed"],"Blue":["\ud30c\ub780\uc0c9","Xanh lam"],"Green":["\ub179\uc0c9","Xanh l\u00e1"],"Purple":["\ubcf4\ub77c\uc0c9","T\u00edm"],"Orange":["\uc8fc\ud669\uc0c9","Cam"],"Gray":["\ud68c\uc0c9","X\u00e1m"],"Fees and contract import require a separate project finance grant after registration.":["\uc6a9\uc5ed\ube44 \ubc0f \uacc4\uc57d\uc11c \uac00\uc838\uc624\uae30\ub294 \ub4f1\ub85d \ud6c4 \ubcc4\ub3c4\uc758 \ud504\ub85c\uc81d\ud2b8 \uc7ac\ubb34 \uad8c\ud55c\uc774 \ud544\uc694\ud569\ub2c8\ub2e4.","Ph\u00ed v\u00e0 nh\u1eadp h\u1ee3p \u0111\u1ed3ng c\u1ea7n quy\u1ec1n t\u00e0i ch\u00ednh ri\u00eang sau khi \u0111\u0103ng k\u00fd."],"Project intake unavailable":["\ud504\ub85c\uc81d\ud2b8 \ub4f1\ub85d \uc815\ubcf4\ub97c \uc870\ud68c\ud560 \uc218 \uc5c6\uc2b5\ub2c8\ub2e4.","Kh\u00f4ng truy c\u1eadp \u0111\u01b0\u1ee3c d\u1eef li\u1ec7u \u0111\u0103ng k\u00fd d\u1ef1 \u00e1n."]},
 ...{"Management access":["\uc7ac\ubb34\u00b7\uc778\ub825 \uc870\ud68c \uad8c\ud55c","Quy\u1ec1n t\u00e0i ch\u00ednh v\u00e0 nh\u00e2n l\u1ef1c"],"Finance access":["\ud504\ub85c\uc81d\ud2b8 \uc7ac\ubb34 \uad8c\ud55c","Quy\u1ec1n t\u00e0i ch\u00ednh d\u1ef1 \u00e1n"],"Workforce access":["\uc804\uc0ac \uc778\ub825 \uc870\ud68c \uad8c\ud55c","Quy\u1ec1n xem nh\u00e2n l\u1ef1c"],"Grant finance access":["\uc7ac\ubb34 \uad8c\ud55c \ubd80\uc5ec","C\u1ea5p quy\u1ec1n t\u00e0i ch\u00ednh"],"Grant workforce access":["\uc778\ub825 \uc870\ud68c \uad8c\ud55c \ubd80\uc5ec","C\u1ea5p quy\u1ec1n xem nh\u00e2n l\u1ef1c"],"Revoke access":["\uad8c\ud55c \ud68c\uc218","Thu h\u1ed3i quy\u1ec1n"],"Grantee":["\uad8c\ud55c \ub300\uc0c1\uc790","Ng\u01b0\u1eddi \u0111\u01b0\u1ee3c c\u1ea5p quy\u1ec1n"],"Planner":["\uc778\ub825 \uacc4\ud68d \ub2f4\ub2f9\uc790","Ng\u01b0\u1eddi l\u1eadp k\u1ebf ho\u1ea1ch"],"Person whose aggregate is visible":["\uacf5\uc218 \uc9d1\uacc4 \uc870\ud68c \ub300\uc0c1","Ng\u01b0\u1eddi c\u00f3 gi\u1edd t\u1ed5ng h\u1ee3p \u0111\u01b0\u1ee3c xem"],"Finance reader":["\uc7ac\ubb34 \uc870\ud68c","\u0110\u1ecdc t\u00e0i ch\u00ednh"],"Finance drafter":["\uc7ac\ubb34 \uae30\ub85d \uc791\uc131","Nh\u1eadp t\u00e0i ch\u00ednh"],"Explicit grant only. Administrators cannot grant themselves access. Workforce grants expose aggregates, not other project identities.":["\uba85\uc2dc\uc801\uc73c\ub85c \ubd80\uc5ec\ub41c \uad8c\ud55c\ub9cc \uc801\uc6a9\ud569\ub2c8\ub2e4. \uad00\ub9ac\uc790\ub294 \uc790\uc2e0\uc5d0\uac8c \uad8c\ud55c\uc744 \ubd80\uc5ec\ud560 \uc218 \uc5c6\uc2b5\ub2c8\ub2e4. \uc778\ub825 \uad8c\ud55c\uc740 \uc9d1\uacc4\ub9cc \uc870\ud68c\ud558\uba70 \ud0c0 \ud504\ub85c\uc81d\ud2b8 \uc815\ubcf4\ub294 \uacf5\uac1c\ud558\uc9c0 \uc54a\uc2b5\ub2c8\ub2e4.","Ch\u1ec9 c\u1ea5p quy\u1ec1n r\u00f5 r\u00e0ng. Qu\u1ea3n tr\u1ecb vi\u00ean kh\u00f4ng t\u1ef1 c\u1ea5p quy\u1ec1n. Quy\u1ec1n nh\u00e2n l\u1ef1c ch\u1ec9 xem t\u1ed5ng h\u1ee3p, kh\u00f4ng th\u1ea5y d\u1ef1 \u00e1n kh\u00e1c."],"Delegation history":["\uad8c\ud55c \ubcc0\uacbd \uc774\ub825","L\u1ecbch s\u1eed c\u1ea5p quy\u1ec1n"],"Grant or change":["\ubd80\uc5ec \ub610\ub294 \ubcc0\uacbd","C\u1ea5p ho\u1eb7c \u0111\u1ed5i"],"No grants":["\uad8c\ud55c \ubd80\uc5ec \ub0b4\uc5ed \uc5c6\uc74c","Ch\u01b0a c\u1ea5p quy\u1ec1n"],"Existing grants are not changed automatically.":["\uae30\uc874 \uad8c\ud55c\uc740 \uc790\ub3d9 \ubcc0\uacbd\ud558\uc9c0 \uc54a\uc2b5\ub2c8\ub2e4.","Kh\u00f4ng t\u1ef1 thay \u0111\u1ed5i quy\u1ec1n hi\u1ec7n c\u00f3."]},

 ...{"Choose how to create the project":["\ud504\ub85c\uc81d\ud2b8 \uc0dd\uc131 \ubc29\ubc95 \uc120\ud0dd","Ch\u1ecdn c\u00e1ch t\u1ea1o d\u1ef1 \u00e1n"],"Step 1 of 2":["1/2 \ub2e8\uacc4","B\u01b0\u1edbc 1/2"],"Step 2 of 2":["2/2 \ub2e8\uacc4","B\u01b0\u1edbc 2/2"],"Use a template":["\ud15c\ud50c\ub9bf \uc0ac\uc6a9","D\u00f9ng m\u1eabu"],"Select a template after registration.":["\ub4f1\ub85d \ud6c4 \uc218\ud589 \ub2e8\uacc4 \ud15c\ud50c\ub9bf\uc744 \uc120\ud0dd\ud569\ub2c8\ub2e4.","Ch\u1ecdn m\u1eabu giai \u0111o\u1ea1n sau khi \u0111\u0103ng k\u00fd."],"Manually create project":["\uc9c1\uc811 \ud504\ub85c\uc81d\ud2b8 \uc0dd\uc131","T\u1ea1o d\u1ef1 \u00e1n th\u1ee7 c\u00f4ng"],"Create the project and configure phases manually.":["\ud504\ub85c\uc81d\ud2b8\ub97c \ub4f1\ub85d\ud558\uace0 \uc218\ud589 \ub2e8\uacc4\ub97c \uc9c1\uc811 \uc124\uc815\ud569\ub2c8\ub2e4.","\u0110\u0103ng k\u00fd v\u00e0 thi\u1ebft l\u1eadp giai \u0111o\u1ea1n th\u1ee7 c\u00f4ng."],"Contract-based generation is not available yet.":["\uacc4\uc57d\uc11c \uae30\ubc18 \uc790\ub3d9 \uc0dd\uc131\uc740 \uc544\uc9c1 \uc0ac\uc6a9\ud560 \uc218 \uc5c6\uc2b5\ub2c8\ub2e4.","Ch\u01b0a h\u1ed7 tr\u1ee3 t\u1ea1o t\u1ef1 \u0111\u1ed9ng t\u1eeb h\u1ee3p \u0111\u1ed3ng."],"Only supported registration fields are shown. Client, category, start date and fee intake require further development.":["\ud604\uc7ac \ub4f1\ub85d \uac00\ub2a5\ud55c \ud56d\ubaa9\ub9cc \ud45c\uc2dc\ud569\ub2c8\ub2e4. \uace0\uac1d\u00b7\ubd84\ub958\u00b7\ucc29\uc218\uc77c\u00b7\uc6a9\uc5ed\ube44 \uc785\ub825\uc740 \ucd94\uac00 \uac1c\ubc1c\uc774 \ud544\uc694\ud569\ub2c8\ub2e4.","Ch\u1ec9 hi\u1ec3n th\u1ecb tr\u01b0\u1eddng \u0111\u00e3 h\u1ed7 tr\u1ee3. Kh\u00e1ch h\u00e0ng, ph\u00e2n lo\u1ea1i, ng\u00e0y b\u1eaft \u0111\u1ea7u v\u00e0 ph\u00ed c\u1ea7n ph\u00e1t tri\u1ec3n th\u00eam."],"Open created project":["\uc0dd\uc131\ub41c \ud504\ub85c\uc81d\ud2b8 \uc5f4\uae30","M\u1edf d\u1ef1 \u00e1n \u0111\u00e3 t\u1ea1o"],"Project created.":["\ud504\ub85c\uc81d\ud2b8\ub97c \uc0dd\uc131\ud588\uc2b5\ub2c8\ub2e4.","\u0110\u00e3 t\u1ea1o d\u1ef1 \u00e1n."],"Create":["\uc0dd\uc131","T\u1ea1o"],"Next":["\ub2e4\uc74c","Ti\u1ebfp theo"],"Back":["\uc774\uc804","Quay l\u1ea1i"]},

 "Project registration requests":["\ud504\ub85c\uc81d\ud2b8 \ub4f1\ub85d \uc694\uccad \ub0b4\uc5ed", "Y\u00eau c\u1ea7u \u0111\u0103ng k\u00fd d\u1ef1 \u00e1n"],
 "Requested by":["\uc694\uccad\uc790", "Ng\u01b0\u1eddi y\u00eau c\u1ea7u"],
 "Request reason":["\uc694\uccad \uc0ac\uc720", "L\u00fd do y\u00eau c\u1ea7u"],
 "Requested at":["\uc694\uccad\uc77c", "Ng\u00e0y y\u00eau c\u1ea7u"],
 "Review result":["\uac80\ud1a0 \uacb0\uacfc", "K\u1ebft qu\u1ea3 xem x\u00e9t"],
 "Review note":["\uac80\ud1a0 \uc758\uacac", "\u00dd ki\u1ebfn xem x\u00e9t"],
 "Approve project request":["\ud504\ub85c\uc81d\ud2b8 \ub4f1\ub85d \uc2b9\uc778", "Ph\u00ea duy\u1ec7t y\u00eau c\u1ea7u d\u1ef1 \u00e1n"],
 "Reject project request":["\ud504\ub85c\uc81d\ud2b8 \ub4f1\ub85d \ubc18\ub824", "T\u1eeb ch\u1ed1i y\u00eau c\u1ea7u d\u1ef1 \u00e1n"],
 "No project registration requests":["\ud504\ub85c\uc81d\ud2b8 \ub4f1\ub85d \uc694\uccad\uc774 \uc5c6\uc2b5\ub2c8\ub2e4.", "Ch\u01b0a c\u00f3 y\u00eau c\u1ea7u \u0111\u0103ng k\u00fd d\u1ef1 \u00e1n."],
 "Previous requests":["\uc774\uc804 \ub0b4\uc5ed", "Y\u00eau c\u1ea7u tr\u01b0\u1edbc"],
 "Next requests":["\ub2e4\uc74c \ub0b4\uc5ed", "Y\u00eau c\u1ea7u ti\u1ebfp theo"],
 "Project registration request unavailable":["\ud504\ub85c\uc81d\ud2b8 \ub4f1\ub85d \uc694\uccad\uc744 \ubd88\ub7ec\uc62c \uc218 \uc5c6\uc2b5\ub2c8\ub2e4.", "Kh\u00f4ng th\u1ec3 t\u1ea3i y\u00eau c\u1ea7u \u0111\u0103ng k\u00fd d\u1ef1 \u00e1n."],
 "Pending review":["\uac80\ud1a0 \ub300\uae30", "Ch\u1edd xem x\u00e9t"],

 "Search roles":["\uc5ed\ud560 \uac80\uc0c9", "T\u00ecm vai tr\u00f2"],
 "Role details":["\uc5ed\ud560 \uc0c1\uc138", "Chi ti\u1ebft vai tr\u00f2"],
 "View role details":["\uc5ed\ud560 \uc0c1\uc138 \ubcf4\uae30", "Xem chi ti\u1ebft vai tr\u00f2"],
 "No matching roles":["\uc77c\uce58\ud558\ub294 \uc5ed\ud560 \uc5c6\uc74c", "Kh\u00f4ng t\u00ecm th\u1ea5y vai tr\u00f2"],

 "Work management":["\uc5c5\ubb34 \uad00\ub9ac","Qu\u1ea3n l\u00fd c\u00f4ng vi\u1ec7c"],
 "Collapse navigation":["\ud0d0\uc0c9 \uba54\ub274 \uc811\uae30", "Thu g\u1ecdn \u0111i\u1ec1u h\u01b0\u1edbng"],
 "Expand navigation":["\ud0d0\uc0c9 \uba54\ub274 \ud3bc\uce58\uae30", "M\u1edf r\u1ed9ng \u0111i\u1ec1u h\u01b0\u1edbng"],
 "Navigation path":["\ud604\uc7ac \uba54\ub274 \uacbd\ub85c", "\u0110\u01b0\u1eddng d\u1eabn \u0111i\u1ec1u h\u01b0\u1edbng"],
 "Clear selection":["\uc120\ud0dd \ud574\uc81c", "B\u1ecf ch\u1ecdn"],
 "Loading settings\u2026":["\uc124\uc815\uc744 \ubd88\ub7ec\uc624\ub294 \uc911\u2026", "\u0110ang t\u1ea3i c\u00e0i \u0111\u1eb7t\u2026"],
 "Setting unavailable or permission changed.":["\uc124\uc815\uc744 \uc0ac\uc6a9\ud560 \uc218 \uc5c6\uac70\ub098 \uad8c\ud55c\uc774 \ubcc0\uacbd\ub418\uc5c8\uc2b5\ub2c8\ub2e4.", "C\u00e0i \u0111\u1eb7t kh\u00f4ng kh\u1ea3 d\u1ee5ng ho\u1eb7c quy\u1ec1n \u0111\u00e3 thay \u0111\u1ed5i."],

 "Project managers may manage categories only.":["\ud504\ub85c\uc81d\ud2b8 \uad00\ub9ac\uc790\ub294 \ud574\ub2f9 \ud504\ub85c\uc81d\ud2b8\uc758 \uc5c5\ubb34 \ubd84\ub958\ub9cc \uad00\ub9ac\ud560 \uc218 \uc788\uc2b5\ub2c8\ub2e4.", "Qu\u1ea3n l\u00fd d\u1ef1 \u00e1n ch\u1ec9 c\u00f3 th\u1ec3 qu\u1ea3n l\u00fd danh m\u1ee5c c\u1ee7a d\u1ef1 \u00e1n."],
 "Project manager":["\ud504\ub85c\uc81d\ud2b8 \uad00\ub9ac\uc790", "Qu\u1ea3n l\u00fd d\u1ef1 \u00e1n"],
 "Project member":["\ud504\ub85c\uc81d\ud2b8 \uad6c\uc131\uc6d0", "Th\u00e0nh vi\u00ean d\u1ef1 \u00e1n"],
 "Change project role":["\ud504\ub85c\uc81d\ud2b8 \uc5ed\ud560 \ubcc0\uacbd", "\u0110\u1ed5i vai tr\u00f2 d\u1ef1 \u00e1n"],
 "Project role":["\ud504\ub85c\uc81d\ud2b8 \uc5ed\ud560", "Vai tr\u00f2 d\u1ef1 \u00e1n"],

 "Loading\u2026":["\ub85c\ub4dc \uc911\u2026","\u0110ang t\u1ea3i\u2026"],
 "Edit task project":["\uc5c5\ubb34 \ud504\ub85c\uc81d\ud2b8 \uc218\uc815", "S\u1eeda d\u1ef1 \u00e1n c\u00f4ng vi\u1ec7c"],
 "Project lifecycle":["\ud504\ub85c\uc81d\ud2b8 \uc0c1\ud0dc", "Tr\u1ea1ng th\u00e1i d\u1ef1 \u00e1n"],
 "Active project":["\uc9c4\ud589 \ud504\ub85c\uc81d\ud2b8", "D\u1ef1 \u00e1n \u0111ang ho\u1ea1t \u0111\u1ed9ng"],
 "Archived project":["\ubcf4\uad00 \ud504\ub85c\uc81d\ud2b8", "D\u1ef1 \u00e1n l\u01b0u tr\u1eef"],
 "Project state change reason":["\ud504\ub85c\uc81d\ud2b8 \uc0c1\ud0dc \ubcc0\uacbd \uc0ac\uc720", "L\u00fd do thay \u0111\u1ed5i tr\u1ea1ng th\u00e1i d\u1ef1 \u00e1n"],

 "Task categories":["\uc5c5\ubb34 \ubd84\ub958", "Danh m\u1ee5c c\u00f4ng vi\u1ec7c"],
 "Create category":["\ubd84\ub958 \ucd94\uac00", "T\u1ea1o danh m\u1ee5c"],
 "Edit category":["\ubd84\ub958 \uc218\uc815", "S\u1eeda danh m\u1ee5c"],
 "Category name":["\ubd84\ub958 \uc774\ub984", "T\u00ean danh m\u1ee5c"],
 "General category":["\uc77c\ubc18 \uc5c5\ubb34 \ubd84\ub958", "Danh m\u1ee5c chung"],
 "Category state":["\ubd84\ub958 \uc0c1\ud0dc", "Tr\u1ea1ng th\u00e1i danh m\u1ee5c"],
 "Enabled for new tasks":["\uc2e0\uaddc \uc5c5\ubb34 \ub4f1\ub85d \uac00\ub2a5", "Cho ph\u00e9p t\u1ea1o c\u00f4ng vi\u1ec7c m\u1edbi"],
 "Disabled for new tasks":["\uc2e0\uaddc \uc5c5\ubb34 \ub4f1\ub85d \uc81c\ud55c", "Kh\u00f4ng cho ph\u00e9p t\u1ea1o c\u00f4ng vi\u1ec7c m\u1edbi"],

 "Projects":["\uc218\ud589 \ud504\ub85c\uc81d\ud2b8","D\u1ef1 \u00e1n"],
 "Task projects":["\uc5c5\ubb34 \ud504\ub85c\uc81d\ud2b8", "D\u1ef1 \u00e1n c\u00f4ng vi\u1ec7c"],
 "Project code":["\ud504\ub85c\uc81d\ud2b8 \ucf54\ub4dc", "M\u00e3 d\u1ef1 \u00e1n"],
 "Project name":["\ud504\ub85c\uc81d\ud2b8\uba85", "T\u00ean d\u1ef1 \u00e1n"],
 "Project members":["\ud504\ub85c\uc81d\ud2b8 \ucc38\uc5ec\uc790", "Th\u00e0nh vi\u00ean d\u1ef1 \u00e1n"],
 "Create project":["\ud504\ub85c\uc81d\ud2b8 \uc0dd\uc131", "T\u1ea1o d\u1ef1 \u00e1n"],
 "Add project member":["\ucc38\uc5ec\uc790 \ucd94\uac00", "Th\u00eam th\u00e0nh vi\u00ean"],
 "Remove project member":["\ucc38\uc5ec\uc790 \uc81c\uc678", "X\u00f3a th\u00e0nh vi\u00ean"],
 "Remove {name} from this project?":["{name}\uc758 \ud504\ub85c\uc81d\ud2b8 \uc811\uadfc\uc744 \ud68c\uc218\ud558\uc2dc\uaca0\uc2b5\ub2c8\uae4c?", "Thu h\u1ed3i quy\u1ec1n d\u1ef1 \u00e1n c\u1ee7a {name}?"],
 "Private task content is not available to administrators.":["\uac1c\uc778 \uc5c5\ubb34 \ub0b4\uc6a9\uc740 \uad00\ub9ac\uc790\uc5d0\uac8c \ub178\ucd9c\ub418\uc9c0 \uc54a\uc2b5\ub2c8\ub2e4.", "Qu\u1ea3n tr\u1ecb vi\u00ean kh\u00f4ng xem n\u1ed9i dung c\u00f4ng vi\u1ec7c ri\u00eang."],

 "Administrator roles":["관리자 역할", "Vai trò quản trị"],
 "Scoped employees":["관리 범위 내 직원", "Nhân viên trong phạm vi"],
 "Security policies":["보안 정책", "Chính sách bảo mật"],
 "Room message rules":["채팅방 메시지 규칙", "Quy tắc tin nhắn phòng"],
 "Meeting management":["회의 관리", "Quản lý cuộc họp"],
 "Resources and reports":["자원 및 보고서", "Tài nguyên và báo cáo"],
 "New role":["역할 추가", "Thêm vai trò"],
 "Edit role":["역할 수정", "Sửa vai trò"],
 "Role name":["역할 이름", "Tên vai trò"],
 "Parent role":["상위 역할", "Vai trò cha"],
 "Permission actions":["허용 작업", "Quyền thao tác"],
 "Department scope":["부서 관리 범위", "Phạm vi phòng ban"],
 "Role members":["역할 소속 직원", "Thành viên vai trò"],
 "Role valid":["유효", "Hợp lệ"],
 "Role invalid":["범위 또는 권한 불일치", "Phạm vi hoặc quyền không hợp lệ"],
 "Root role":["독립 역할", "Vai trò độc lập"],
 "directory.read":["직원 조회", "Xem nhân viên"],
 "employee.job.write":["직책 수정", "Sửa chức danh"],
 "delegate":["하위 역할 위임", "Ủy quyền vai trò con"],
 "Custom roles grant only explicitly scoped administrative actions. Built-in roles are protected.":["사용자 정의 역할은 지정한 범위의 관리 작업만 허용합니다. 기본 관리자 역할은 보호됩니다.", "Vai trò tùy chỉnh chỉ cấp thao tác quản trị trong phạm vi chỉ định. Vai trò hệ thống được bảo vệ."],
 "Review permissions":["유효 권한 확인", "Kiểm tra quyền hiệu lực"],
 "Edit job title":["직책 수정", "Sửa chức danh"],
 "Delete empty role":["빈 역할 삭제", "Xóa vai trò trống"],
 "Governance migration required":["관리 정책 데이터베이스 이전이 필요합니다.", "Cần nâng cấp cơ sở dữ liệu quản trị."],
 "Governance policy unavailable":["관리 정책을 불러올 수 없습니다.", "Không thể tải chính sách quản trị."],
 "Invalid governance fields":["관리 정책 입력값이 잘못되었습니다.", "Thông tin chính sách quản trị không hợp lệ."],
 "Governance record changed. Refresh and try again.":["관리 정보가 변경되었습니다. 새로고침 후 다시 시도하세요.", "Hồ sơ quản trị đã thay đổi. Hãy làm mới và thử lại."],
 "Role exceeds parent permission or scope":["상위 역할의 권한 또는 범위를 초과합니다.", "Vai trò vượt quá quyền hoặc phạm vi cha."],
 "Role member must be an active employee within scope":["역할 소속자는 범위 내 활성 직원이어야 합니다.", "Thành viên vai trò phải là nhân viên đang hoạt động trong phạm vi."],
 "Remove role assignments and child roles first":["역할 배정 및 하위 역할을 먼저 제거하세요.", "Xóa phân công và vai trò con trước."],
 "Existing child role exceeds proposed scope":["기존 하위 역할이 변경하려는 범위를 초과합니다.", "Vai trò con hiện có vượt quá phạm vi đề xuất."],
 "Role name already exists":["이미 등록된 역할 이름입니다.", "Tên vai trò đã tồn tại."],
 "Role limit reached":["역할 등록 한도에 도달했습니다.", "Đã đạt giới hạn vai trò."],
 "Employee not found in scope":["관리 범위 내 직원을 찾을 수 없습니다.", "Không tìm thấy nhân viên trong phạm vi."],
 "Allowed":["허용", "Cho phép"],
 "Denied":["제한", "Từ chối"],
 "Self-service profile editing":["직원 본인 정보 수정", "Tự sửa hồ sơ"],
 "Allow display name changes":["표시 이름 수정 허용", "Cho phép đổi tên hiển thị"],
 "Allow bio changes":["소개 수정 허용", "Cho phép sửa giới thiệu"],
 "Allow avatar changes":["프로필 사진 수정 허용", "Cho phép đổi ảnh đại diện"],
 "Directory presentation":["연락처 정보 표시", "Hiển thị danh bạ"],
 "Show bio to other employees":["다른 직원에게 소개 표시", "Hiển thị giới thiệu cho nhân viên khác"],
 "Show job title to other employees":["다른 직원에게 직책 표시", "Hiển thị chức danh cho nhân viên khác"],
 "Show avatar to other employees":["다른 직원에게 사진 표시", "Hiển thị ảnh đại diện cho nhân viên khác"],
 "Message and meeting policy":["메시지 및 회의 정책", "Chính sách tin nhắn và cuộc họp"],
 "Allow room moderator recall":["채팅방 관리자 회수 허용", "Cho phép quản trị phòng thu hồi"],
 "Allow new meeting recordings":["새 회의 녹화 허용", "Cho phép ghi hình cuộc họp mới"],
 "All admitted participants must still consent. Existing recordings retain their original access rules.":["참여자 전원 동의는 유지되며 기존 녹화의 접근권한은 보존됩니다.", "Vẫn cần tất cả người tham dự đồng ý. Giữ nguyên quyền truy cập bản ghi hiện có."],
 "Attachment security":["첨부파일 보안", "Bảo mật tệp đính kèm"],
 "Allow new attachments":["새 첨부파일 허용", "Cho phép tệp đính kèm mới"],
 "Allow attachment access":["첨부파일 접근 허용", "Cho phép truy cập tệp"],
 "Maximum attachment bytes":["첨부파일 최대 바이트", "Số byte tệp tối đa"],
 "Attachment storage limit (bytes)":["첨부파일 저장 한도(바이트)", "Giới hạn lưu tệp (byte)"],
 "Blocked extensions (comma-separated)":["차단 확장자(쉼표 구분)", "Đuôi tệp bị chặn (dấu phẩy)"],
 "Retention preview days":["보존 검토 기간(일)", "Số ngày xem trước lưu giữ"],
 "No content is deleted automatically.":["데이터가 자동으로 삭제되지 않습니다.", "Không tự động xóa nội dung."],
 "Maximum session age (seconds)":["최대 세션 사용 기간(초)", "Thời hạn phiên tối đa (giây)"],
 "Save governance policy":["관리 정책 저장", "Lưu chính sách quản trị"],
 "Review and save this policy?":["관리 정책을 검토하고 저장하시겠습니까?", "Xem lại và lưu chính sách này?"],
 "Organization profile editing policy denies this action":["조직 프로필 수정 정책에 의해 제한됩니다.", "Chính sách hồ sơ tổ chức không cho phép thao tác."],
 "Organization recording policy denies this action":["조직 회의 녹화 정책에 의해 제한됩니다.", "Chính sách ghi hình tổ chức không cho phép thao tác."],
 "Organization attachment policy denies this file":["조직 첨부파일 정책에서 허용하지 않는 파일입니다.", "Chính sách tệp tổ chức không cho phép tệp này."],
 "Organization attachment access denied":["조직 첨부파일 접근 정책에 의해 제한됩니다.", "Chính sách truy cập tệp tổ chức từ chối."],
 "Organization storage limit reached":["조직 저장 한도에 도달했습니다.", "Đã đạt giới hạn lưu trữ tổ chức."],
 "Session expired by organization policy":["조직 정책에 따라 로그인 세션이 만료되었습니다.", "Phiên đăng nhập đã hết hạn theo chính sách tổ chức."],
 "Room message policy denies this action":["채팅방 메시지 정책에 의해 제한됩니다.", "Chính sách tin nhắn phòng không cho phép thao tác."],
 "Room rules may restrict but never override an organization-wide deny. Moderator recall must be enabled at both levels.":["채팅방 규칙은 조직 전체 금지 정책을 완화할 수 없습니다. 관리자 회수는 두 수준 모두 허용되어야 합니다.", "Quy tắc phòng chỉ được hạn chế thêm. Thu hồi của quản trị viên cần bật ở cả hai cấp."],
 "New room rule":["채팅방 규칙 추가", "Thêm quy tắc phòng"],
 "Edit room rule":["채팅방 규칙 수정", "Sửa quy tắc phòng"],
 "Meeting ID":["회의 ID", "ID cuộc họp"],
 "Meeting type":["회의 유형", "Loại cuộc họp"],
 "Participants":["참여 인원", "Người tham dự"],
 "Recording status":["녹화 상태", "Trạng thái ghi hình"],
 "Recording ID":["녹화 ID", "ID bản ghi"],
 "Recording inventory":["녹화 현황", "Danh sách bản ghi"],
 "Meeting metadata only. Conversation content, participants and recording downloads remain separately protected.":["회의 운영 정보만 표시합니다. 대화 본문·참여자 신원·녹화 다운로드는 별도 권한으로 보호됩니다.", "Chỉ hiển thị siêu dữ liệu vận hành. Nội dung, danh tính và tải bản ghi có quyền riêng."],
 "Scheduled":["예약", "Đã lên lịch"],
 "Ringing":["호출 중", "Đang gọi"],
 "Ended":["종료", "Đã kết thúc"],
 "Cancelled":["취소", "Đã hủy"],
 "Declined":["거절", "Đã từ chối"],
 "Missed":["부재중", "Bỏ lỡ"],
 "Recording":["녹화 중", "Đang ghi"],
 "Consent":["동의 대기", "Chờ đồng ý"],
 "Starting":["시작 중", "Đang bắt đầu"],
 "Stopping":["종료 중", "Đang dừng"],
 "Processing":["처리 중", "Đang xử lý"],
 "Failed":["실패", "Thất bại"],
 "Off":["꺼짐", "Tắt"],
 "Attachment count":["첨부파일 수", "Số tệp đính kèm"],
 "Attachment bytes":["첨부파일 저장량", "Dung lượng tệp"],
 "Recording bytes":["녹화 저장량", "Dung lượng bản ghi"],
 "Feedback automation access changed":["제보 자동화 권한 변경","Thay đổi quyền tự động hóa góp ý"],
 "Audit events":["관리 이력 건수", "Số sự kiện kiểm toán"],
 "Accounting consistency":["저장량 집계 정합성", "Tính nhất quán lưu trữ"],
 "Verified":["일치", "Khớp"],
 "Mismatch":["불일치", "Không khớp"],
 "Retention preview":["보존 정책 미리보기", "Xem trước lưu giữ"],
 "Retention not configured":["보존 기간 미설정", "Chưa đặt thời hạn lưu giữ"],
 "Older messages":["기한 초과 메시지", "Tin nhắn cũ hơn"],
 "Cutoff":["기준일", "Ngày giới hạn"],
 "Daily activity (30 days)":["일별 사용량(30일)", "Hoạt động mỗi ngày (30 ngày)"],
 "Day":["일자", "Ngày"],
 "Active senders":["메시지 작성 직원 수", "Số người gửi"],
 "Local message attachment storage only. Meeting recording storage is counted separately.":["메시지 첨부파일 저장량 기준입니다. 회의 녹화 저장량은 별도 집계합니다.", "Chỉ tính lưu trữ tệp tin nhắn. Dung lượng bản ghi được tính riêng."],
 "custom-role.create":["관리자 역할 추가", "Thêm vai trò quản trị"],
 "custom-role.update":["관리자 역할 수정", "Sửa vai trò quản trị"],
 "custom-role.delete":["관리자 역할 삭제", "Xóa vai trò quản trị"],
 "employee.scoped-job":["범위 내 직책 수정", "Sửa chức danh trong phạm vi"],
 "governance.update":["관리 정책 변경", "Đổi chính sách quản trị"],
 "room-message-rules.update":["채팅방 규칙 변경", "Đổi quy tắc phòng"],

 "Sender-only edit and recall rules remain in force. Group size exceptions are managed separately.":["메시지 편집·회수는 작성자만 할 수 있습니다. 그룹 인원 예외는 별도 관리합니다.","Chỉ người gửi được sửa và thu hồi tin nhắn. Ngoại lệ số thành viên được quản lý riêng."],
 "Invitations":["직원 초대", "Lời mời nhân viên"],
 "New invitation":["초대 요청", "Yêu cầu lời mời"],
 "Approval pending":["승인 대기", "Chờ phê duyệt"],
 "Approved":["승인됨", "Đã phê duyệt"],
 "Rejected":["반려", "Đã từ chối"],
 "Revoked":["취소됨", "Đã thu hồi"],
 "Consumed":["등록 완료", "Đã đăng ký"],
 "Expired":["만료", "Hết hạn"],
 "Approve and issue link":["승인 및 링크 발급", "Phê duyệt và tạo liên kết"],
 "Rotate link":["링크 재발급", "Tạo lại liên kết"],
 "Reject":["반려", "Từ chối"],
 "Revoke invitation":["초대 취소", "Thu hồi lời mời"],
 "Requested by":["요청자", "Người yêu cầu"],
 "Registration status":["등록 상태", "Trạng thái đăng ký"],
 "Review required":["확인 필요", "Cần kiểm tra"],
 "Ready":["등록 준비 완료", "Sẵn sàng"],
 "Share this one-time link securely. It expires in 24 hours and will not be shown again after refresh.":["이 일회용 링크를 안전하게 전달하세요. 24시간 후 만료되며 새로고침하면 다시 표시되지 않습니다.", "Chia sẻ liên kết một lần này một cách an toàn. Hết hạn sau 24 giờ và không hiện lại khi làm mới."],
 "Copy link":["링크 복사", "Sao chép liên kết"],
 "Link copied":["링크 복사됨", "Đã sao chép liên kết"],
 "Invitation link":["초대 링크", "Liên kết lời mời"],
 "Invitations are approved before a link is issued. Employees choose their own passwords. Links are delivered manually.":["승인 후 초대 링크가 발급되며 직원이 직접 비밀번호를 설정합니다. 링크 전달은 수동입니다.", "Lời mời phải được phê duyệt trước khi tạo liên kết. Nhân viên tự đặt mật khẩu. Gửi liên kết thủ công."],
 "Confirm invitation action?":["초대 상태를 변경하시겠습니까?", "Xác nhận thay đổi lời mời?"],
 "Invitation migration required":["초대 기능 데이터베이스 이전이 필요합니다.", "Cần nâng cấp cơ sở dữ liệu lời mời."],
 "Invitation registration unavailable":["초대 등록 기능을 사용할 수 없습니다.", "Không thể đăng ký qua lời mời."],
 "Invalid invitation fields":["잘못된 초대 정보입니다.", "Thông tin lời mời không hợp lệ."],
 "An active invitation already exists":["진행 중인 초대가 이미 있습니다.", "Đã có lời mời đang hoạt động."],
 "Invitation limit reached":["초대 등록 한도에 도달했습니다.", "Đã đạt giới hạn lời mời."],
 "Invalid invitation action":["잘못된 초대 작업입니다.", "Thao tác lời mời không hợp lệ."],
 "Invitation changed. Refresh and try again.":["초대 정보가 변경되었습니다. 새로고침 후 다시 시도하세요.", "Lời mời đã thay đổi. Hãy làm mới và thử lại."],
 "Invitation action unavailable":["현재 상태에서는 해당 작업을 할 수 없습니다.", "Không thể thao tác ở trạng thái hiện tại."],
 "invitation.request":["초대 요청", "Yêu cầu lời mời"],
 "invitation.approve":["초대 승인", "Phê duyệt lời mời"],
 "invitation.rotate":["초대 링크 재발급", "Tạo lại liên kết lời mời"],
 "invitation.reject":["초대 반려", "Từ chối lời mời"],
 "invitation.revoke":["초대 취소", "Thu hồi lời mời"],
 "invitation.redeem":["초대 등록 완료", "Hoàn thành đăng ký qua lời mời"],

 "User groups":["사용자 그룹", "Nhóm người dùng"],
 "Units":["조직 단위", "Đơn vị"],
 "Field settings":["필드 설정", "Cài đặt trường"],
 "Group capacity exceptions":["그룹 인원 예외", "Ngoại lệ số thành viên"],
 "Import employees":["직원 파일 등록", "Nhập nhân viên"],
 "CSV import accepts 1–10 rows. Passwords must be entered separately.":["CSV 파일은 1~10개 행을 지원합니다. 비밀번호는 별도로 입력합니다.", "CSV hỗ trợ 1–10 dòng. Nhập mật khẩu riêng."],
 "Download CSV template":["CSV 양식 다운로드", "Tải mẫu CSV"],
 "Choose CSV file":["CSV 파일 선택", "Chọn tệp CSV"],
 "Invalid CSV template or row":["CSV 양식 또는 행이 잘못되었습니다.", "Mẫu CSV hoặc dòng không hợp lệ."],
 "Duplicate or existing account in CSV":["CSV에 중복 또는 기존 계정이 있습니다.", "CSV có tài khoản trùng hoặc đã tồn tại."],
 "Unknown department ID in CSV":["CSV에 존재하지 않는 부서 ID가 있습니다.", "CSV có ID phòng ban không tồn tại."],
 "{reason} (CSV row {row})":["{reason} (CSV {row}행)", "{reason} (dòng CSV {row})"],
 "Employee record":["직원 관리 정보", "Hồ sơ nhân viên"],
 "Edit employee record":["직원 관리 정보 수정", "Sửa hồ sơ nhân viên"],
 "Primary department":["주 소속 부서", "Phòng ban chính"],
 "Secondary departments":["추가 소속 부서", "Phòng ban bổ sung"],
 "Alias":["별칭", "Bí danh"],
 "Work email":["업무 이메일", "Email công việc"],
 "Employee number":["사번", "Mã nhân viên"],
 "Start date":["입사일", "Ngày bắt đầu"],
 "Direct manager":["직속 관리자", "Quản lý trực tiếp"],
 "Dotted-line manager":["보조 관리자", "Quản lý gián tiếp"],
 "Workforce type":["고용 유형", "Loại nhân sự"],
 "Not assigned":["미지정", "Chưa chỉ định"],
 "Private administration fields. Not shown in the messenger directory.":["관리자 전용 정보입니다. 메신저 연락처에 표시되지 않습니다.", "Thông tin riêng của quản trị. Không hiển thị trong danh bạ."],
 "Loading organization record…":["관리 정보를 불러오는 중…", "Đang tải hồ sơ tổ chức…"],
 "No custom fields configured.":["정의된 사용자 필드가 없습니다.", "Chưa cấu hình trường tùy chỉnh."],
 "Edit value":["값 수정", "Sửa giá trị"],
 "Clear value":["값 지우기", "Xóa giá trị"],
 "Value":["값", "Giá trị"],
 "Inactive field":["비활성 필드", "Trường không hoạt động"],
 "New field":["필드 추가", "Thêm trường"],
 "Edit field":["필드 수정", "Sửa trường"],
 "Field name":["필드 이름", "Tên trường"],
 "Field target":["적용 대상", "Đối tượng trường"],
 "Field type":["필드 유형", "Loại trường"],
 "Text":["텍스트", "Văn bản"],
 "Number":["숫자", "Số"],
 "Date":["날짜", "Ngày"],
 "Choice":["선택값", "Lựa chọn"],
 "Options separated by |":["선택값 구분 기호: |", "Phân cách lựa chọn bằng |"],
 "Existing type, target and options are preserved.":["기존 유형·대상·선택값은 보존됩니다.", "Giữ nguyên loại, đối tượng và lựa chọn hiện có."],
 "Enabled":["사용", "Bật"],
 "New user group":["사용자 그룹 추가", "Thêm nhóm người dùng"],
 "Edit user group":["사용자 그룹 수정", "Sửa nhóm người dùng"],
 "Group name":["그룹 이름", "Tên nhóm"],
 "Direct employees":["직접 지정 직원", "Nhân viên trực tiếp"],
 "Department subtrees":["부서 및 하위 부서", "Phòng ban và cấp dưới"],
 "Effective members":["실제 적용 인원", "Thành viên áp dụng"],
 "Capacity rule":["인원 제한 규칙", "Quy tắc số thành viên"],
 "Default policy":["기본 정책", "Chính sách mặc định"],
 "New unit":["조직 단위 추가", "Thêm đơn vị"],
 "Edit unit":["조직 단위 수정", "Sửa đơn vị"],
 "Unit name":["조직 단위 이름", "Tên đơn vị"],
 "Unit type":["조직 단위 유형", "Loại đơn vị"],
 "Region":["지역", "Khu vực"],
 "Entity":["법인", "Pháp nhân"],
 "Other":["기타", "Khác"],
 "Delete empty group":["빈 그룹 삭제", "Xóa nhóm trống"],
 "Delete empty unit":["빈 단위 삭제", "Xóa đơn vị trống"],
 "Policy groups are not chat groups. Membership follows direct assignments and department subtrees.":["정책 그룹과 채팅 그룹은 별개입니다. 직접 지정과 부서 계층을 기준으로 소속을 계산합니다.", "Nhóm chính sách khác nhóm chat. Thành viên theo chỉ định trực tiếp và cây phòng ban."],
 "Only the super administrator can change capacity rules.":["최고 관리자만 인원 규칙을 변경할 수 있습니다.", "Chỉ quản trị cấp cao được sửa quy tắc số thành viên."],
 "Group room ID":["채팅 그룹 ID", "ID phòng chat nhóm"],
 "Add exception":["예외 추가", "Thêm ngoại lệ"],
 "Edit exception":["예외 수정", "Sửa ngoại lệ"],
 "Remove exception":["예외 제거", "Xóa ngoại lệ"],
 "Room override takes priority. Otherwise the largest matching owner-group limit wins; if none matches, use the organization default.":["채팅방 예외가 우선이며, 없으면 소유자 소속 정책 그룹 중 최대 한도를 적용합니다. 해당 규칙이 없으면 조직 기본값을 적용합니다.", "Ngoại lệ phòng chat ưu tiên. Nếu không có, dùng giới hạn lớn nhất của nhóm chính sách của chủ phòng, rồi mặc định tổ chức."],
 "Invalid organization fields":["잘못된 조직 정보입니다.", "Thông tin tổ chức không hợp lệ."],
 "Invalid organization selection":["잘못된 조직 대상 선택입니다.", "Lựa chọn tổ chức không hợp lệ."],
 "Invalid group capacity":["잘못된 그룹 인원 제한입니다.", "Giới hạn số thành viên không hợp lệ."],
 "Invalid organization date":["잘못된 날짜입니다.", "Ngày không hợp lệ."],
 "Organization extension migration required":["조직 관리 데이터베이스 이전이 필요합니다.", "Cần nâng cấp cơ sở dữ liệu tổ chức."],
 "Organization extension unavailable":["조직 관리 기능을 확인할 수 없습니다.", "Không thể tải chức năng tổ chức."],
 "Remove secondary departments before clearing the primary department":["주 소속을 해제하려면 먼저 추가 소속을 제거하세요.", "Xóa phòng ban bổ sung trước khi bỏ phòng ban chính."],
 "Unknown organization target":["존재하지 않는 조직 대상입니다.", "Đối tượng tổ chức không tồn tại."],
 "Organization record changed. Refresh and try again.":["조직 정보가 변경되었습니다. 새로고침 후 다시 시도하세요.", "Hồ sơ tổ chức đã thay đổi. Hãy làm mới và thử lại."],
 "Invalid department memberships":["잘못된 부서 소속입니다.", "Thành viên phòng ban không hợp lệ."],
 "Invalid work email":["잘못된 업무 이메일입니다.", "Email công việc không hợp lệ."],
 "Invalid manager":["잘못된 관리자 지정입니다.", "Người quản lý không hợp lệ."],
 "Manager hierarchy would contain a cycle":["관리자 계층에 순환 관계가 발생합니다.", "Cây quản lý có vòng lặp."],
 "Work email already exists":["이미 등록된 업무 이메일입니다.", "Email công việc đã tồn tại."],
 "Employee number already exists":["이미 등록된 사번입니다.", "Mã nhân viên đã tồn tại."],
 "Invalid custom field definition":["잘못된 필드 정의입니다.", "Định nghĩa trường không hợp lệ."],
 "Duplicate custom field option":["중복 선택값이 있습니다.", "Lựa chọn trường bị trùng."],
 "Field type, target and existing options cannot be removed or changed":["기존 필드 유형·대상·선택값은 변경하거나 제거할 수 없습니다.", "Không thể đổi hoặc xóa loại, đối tượng và lựa chọn hiện có."],
 "Custom field name already exists":["이미 등록된 필드 이름입니다.", "Tên trường đã tồn tại."],
 "Organization record limit reached":["조직 정보 등록 한도에 도달했습니다.", "Đã đạt giới hạn hồ sơ tổ chức."],
 "Invalid custom field value":["잘못된 사용자 정의 필드 값입니다.", "Giá trị trường tùy chỉnh không hợp lệ."],
 "Remove organization references before deleting":["삭제하기 전에 참조 관계를 제거하세요.", "Xóa các tham chiếu trước khi xóa."],
 "Organization name already exists":["이미 등록된 조직 이름입니다.", "Tên tổ chức đã tồn tại."],
 "Unit type cannot be changed":["조직 단위 유형은 변경할 수 없습니다.", "Không thể đổi loại đơn vị."],
 "Department already belongs to another unit":["다른 조직 단위에 이미 속한 부서입니다.", "Phòng ban đã thuộc đơn vị khác."],
 "Group room not found":["채팅 그룹을 찾을 수 없습니다.", "Không tìm thấy phòng chat nhóm."],
 "staff.record":["직원 관리 정보 변경", "Đổi hồ sơ nhân viên"],
 "field.create":["사용자 정의 필드 추가", "Thêm trường tùy chỉnh"],
 "field.update":["사용자 정의 필드 수정", "Sửa trường tùy chỉnh"],
 "field.value":["사용자 정의 필드 값 수정", "Đổi giá trị trường"],
 "org-group.create":["사용자 그룹 추가", "Thêm nhóm người dùng"],
 "org-group.update":["사용자 그룹 수정", "Sửa nhóm người dùng"],
 "org-group.delete":["사용자 그룹 삭제", "Xóa nhóm người dùng"],
 "org-unit.create":["조직 단위 추가", "Thêm đơn vị"],
 "org-unit.update":["조직 단위 수정", "Sửa đơn vị"],
 "org-unit.delete":["조직 단위 삭제", "Xóa đơn vị"],
 "room.capacity":["채팅 그룹 인원 예외 변경", "Đổi ngoại lệ số thành viên"],

 "More options":["추가 옵션","Tùy chọn khác"],
 "Select destination department":["이동할 부서 선택","Chọn phòng ban đích"],
 "Organization management":["조직 관리", "Quản lý tổ chức"],
 "Product settings":["제품 설정", "Cài đặt sản phẩm"],
 "Organization":["조직", "Tổ chức"],
 "Security and operations":["보안 및 운영", "Bảo mật và vận hành"],
 "Messenger":["메신저", "Nhắn tin"],
 "Messenger policies":["메신저 정책", "Chính sách nhắn tin"],
 "Find a setting":["설정 검색", "Tìm cài đặt"],
 "No matching settings":["일치하는 설정 없음", "Không có cài đặt phù hợp"],
 "Previous":["이전", "Trước"],
 "Next":["다음", "Tiếp theo"],
 "Basic info":["기본 정보", "Thông tin cơ bản"],
 "Job details":["직무 정보", "Thông tin công việc"],
 "Custom info":["사용자 정의 정보", "Thông tin tùy chỉnh"],
 "Access":["접근 권한", "Quyền truy cập"],
 "Custom fields are not configured in this version.":["이 버전에는 사용자 정의 필드 관리가 아직 없습니다.", "Phiên bản này chưa có quản lý trường tùy chỉnh."],
 "Department details":["부서 상세 정보", "Chi tiết phòng ban"],
 "Department ID":["부서 ID", "ID phòng ban"],
 "Direct members":["직접 소속 직원", "Thành viên trực tiếp"],
 "Members in subtree":["하위 부서 포함 인원", "Thành viên gồm phòng ban con"],
 "Subdepartments":["하위 부서", "Phòng ban con"],
 "Select {name}":["{name} 선택", "Chọn {name}"],
 "Select visible employees":["표시된 직원 선택", "Chọn nhân viên đang hiển thị"],
 "Selected {n} employees":["직원 {n}명 선택", "Đã chọn {n} nhân viên"],
 "Change department":["부서 변경", "Đổi phòng ban"],
 "Select up to 100 employees.":["최대 100명까지 선택할 수 있습니다.", "Chọn tối đa 100 nhân viên."],
 "Change department for {n} employees":["직원 {n}명의 부서 변경", "Đổi phòng ban cho {n} nhân viên"],
 "Invalid employee selection":["잘못된 직원 선택입니다.", "Lựa chọn nhân viên không hợp lệ."],
 "Employee department changed. Refresh and try again.":["직원의 부서가 변경되었습니다. 새로고침 후 다시 시도하세요.", "Phòng ban đã thay đổi. Hãy làm mới và thử lại."],
 "employee.department":["직원 부서 변경", "Đổi phòng ban nhân viên"],
 "messenger.policy":["메신저 정책 변경", "Thay đổi chính sách nhắn tin"],
 "Organization-wide defaults":["조직 기본 정책", "Chính sách mặc định toàn tổ chức"],
 "Maximum group size":["그룹 최대 인원", "Số thành viên nhóm tối đa"],
 "Group size includes the owner. Existing groups are preserved when a limit is reduced.":["그룹 소유자를 포함합니다. 한도를 줄여도 기존 그룹 구성은 유지됩니다.", "Bao gồm chủ nhóm. Khi giảm giới hạn, nhóm hiện có được giữ nguyên."],
 "Allow message editing":["메시지 편집 허용", "Cho phép sửa tin nhắn"],
 "Allow message recall":["메시지 회수 허용", "Cho phép thu hồi tin nhắn"],
 "Edit time limit (seconds)":["편집 허용 시간(초)", "Thời hạn sửa (giây)"],
 "Recall time limit (seconds)":["회수 허용 시간(초)", "Thời hạn thu hồi (giây)"],
 "Blank means no time limit.":["비워 두면 시간 제한 없음.", "Để trống nếu không giới hạn thời gian."],
 "Policy revision":["정책 버전", "Phiên bản chính sách"],
 "Save policy":["정책 저장", "Lưu chính sách"],
 "Current policy requires the v19 database migration before editing.":["정책을 편집하려면 v19 데이터베이스 이전이 필요합니다.", "Cần áp dụng nâng cấp cơ sở dữ liệu v19 trước khi chỉnh sửa."],
 "Sender-only rules remain in force. Group-specific exceptions are not available yet.":["작성자 본인 권한은 유지됩니다. 그룹별 예외 규칙은 아직 지원하지 않습니다.", "Chỉ người gửi có quyền. Chưa hỗ trợ ngoại lệ theo nhóm."],
 "Invalid messenger policy":["잘못된 메신저 정책입니다.", "Chính sách nhắn tin không hợp lệ."],
 "Messenger policy changed. Refresh and try again.":["메신저 정책이 변경되었습니다. 새로고침 후 다시 시도하세요.", "Chính sách đã thay đổi. Hãy làm mới và thử lại."],
 "Messenger policy migration required":["메신저 정책 데이터베이스 이전이 필요합니다.", "Cần nâng cấp cơ sở dữ liệu chính sách."],
 "Messenger policy unavailable":["메신저 정책을 확인할 수 없습니다.", "Không thể tải chính sách nhắn tin."],
 "Organization group size limit reached":["조직의 그룹 최대 인원에 도달했습니다.", "Đã đạt giới hạn thành viên nhóm."],
 "Organization message editing policy denies this action":["조직의 메시지 편집 정책에 의해 허용되지 않습니다.", "Chính sách tổ chức không cho phép sửa tin nhắn."],
 "Organization message recall policy denies this action":["조직의 메시지 회수 정책에 의해 허용되지 않습니다.", "Chính sách tổ chức không cho phép thu hồi tin nhắn."],
 "Policy applies to group creation and new member additions.":["새 그룹 생성 및 기존 그룹의 신규 인원 추가에 적용합니다.", "Áp dụng khi tạo nhóm và thêm thành viên mới."],
 "Policy applies to new edit and recall requests.":["새로운 편집 및 회수 요청에 적용합니다.", "Áp dụng cho yêu cầu sửa và thu hồi mới."],
 "Confirm messenger policy change?":["메신저 정책을 변경하시겠습니까?", "Xác nhận thay đổi chính sách nhắn tin?"],

 "Admin Console": [
  "관리자 콘솔",
  "Bảng điều khiển quản trị"
 ],
 "Administrator sign in": [
  "관리자 로그인",
  "Đăng nhập quản trị"
 ],
 "Account": [
  "계정",
  "Tài khoản"
 ],
 "Password": [
  "비밀번호",
  "Mật khẩu"
 ],
 "Sign in": [
  "로그인",
  "Đăng nhập"
 ],
 "Sign out": [
  "로그아웃",
  "Đăng xuất"
 ],
 "Back to messenger": [
  "메신저로 돌아가기",
  "Quay lại trình nhắn tin"
 ],
 "Administration": [
  "관리",
  "Quản trị"
 ],
 "Administration sections": [
  "관리 메뉴",
  "Mục quản trị"
 ],
 "Overview": [
  "개요",
  "Tổng quan"
 ],
 "Employees & roles": [
  "직원 및 권한",
  "Nhân viên và vai trò"
 ],
 "Departments": [
  "부서",
  "Phòng ban"
 ],
 "Sessions": [
  "로그인 세션",
  "Phiên đăng nhập"
 ],
 "Audit log": [
  "관리 이력",
  "Nhật ký quản trị"
 ],
 "No conversation content access.": [
  "대화 내용에 접근할 수 없습니다.",
  "Không có quyền truy cập nội dung hội thoại."
 ],
 "Refresh": [
  "새로고침",
  "Làm mới"
 ],
 "Cancel": [
  "취소",
  "Hủy"
 ],
 "Save": [
  "저장",
  "Lưu"
 ],
 "Close": [
  "닫기",
  "Đóng"
 ],
 "Language": [
  "언어",
  "Ngôn ngữ"
 ],
 "System": [
  "시스템 설정",
  "Theo hệ thống"
 ],
 "Continue as Minh": [
  "Minh 계정으로 계속",
  "Tiếp tục với Minh"
 ],
 "Continue as Jiwon": [
  "Jiwon 계정으로 계속",
  "Tiếp tục với Jiwon"
 ],
 "Private fixture preview — synthetic test accounts only.": [
  "격리 시험 환경 — 테스트 계정 전용",
  "Môi trường kiểm thử riêng — chỉ dùng tài khoản thử nghiệm."
 ],
 "Isolated pilot account.": [
  "업무용 관리자 계정으로 로그인하세요.",
  "Đăng nhập bằng tài khoản quản trị công việc."
 ],
 "Administrator permission required": [
  "관리자 권한이 필요합니다.",
  "Yêu cầu quyền quản trị."
 ],
 "Organization structure": [
  "조직도",
  "Cơ cấu tổ chức"
 ],
 "No departments yet.": [
  "등록된 부서가 없습니다.",
  "Chưa có phòng ban."
 ],
 "Unassigned": [
  "미지정",
  "Chưa phân công"
 ],
 "Root": [
  "최상위",
  "Gốc"
 ],
 "Active sessions · {name}": [
  "활성 로그인 세션 · {name}",
  "Phiên đăng nhập còn hiệu lực · {name}"
 ],
 "Current session": [
  "현재 세션",
  "Phiên hiện tại"
 ],
 "Revoke session": [
  "세션 종료",
  "Thu hồi phiên"
 ],
 "Revoke sessions": [
  "세션 종료",
  "Thu hồi các phiên"
 ],
 "Revoke all sessions": [
  "모든 세션 종료",
  "Thu hồi tất cả phiên"
 ],
 "Revoke this sign-in for {name}?": [
  "{name}의 이 로그인 세션을 종료하시겠습니까?",
  "Thu hồi phiên đăng nhập này của {name}?"
 ],
 "Sign out all sessions for {name}?": [
  "{name}의 모든 로그인 세션을 종료하시겠습니까?",
  "Đăng xuất tất cả phiên của {name}?"
 ],
 "Session ID": [
  "세션 ID",
  "ID phiên"
 ],
 "Expires": [
  "만료 시각",
  "Thời điểm hết hạn"
 ],
 "Actions": [
  "작업",
  "Thao tác"
 ],
 "No active sessions.": [
  "활성 로그인 세션이 없습니다.",
  "Không có phiên đăng nhập còn hiệu lực."
 ],
 "View sessions": [
  "세션 보기",
  "Xem phiên"
 ],
 "Session IDs identify sign-ins. Device names are unavailable.": [
  "세션 ID로 로그인을 구분합니다. 기기 이름은 확인할 수 없습니다.",
  "ID phiên dùng để nhận diện lần đăng nhập. Chưa có tên thiết bị."
 ],
 "Account ID": [
  "사용자 ID",
  "ID tài khoản"
 ],
 "Display name": [
  "표시 이름",
  "Tên hiển thị"
 ],
 "Department": [
  "부서",
  "Phòng ban"
 ],
 "Job title": [
  "직책",
  "Chức danh"
 ],
 "Initial password": [
  "초기 비밀번호",
  "Mật khẩu ban đầu"
 ],
 "3–40 lowercase letters, digits, underscores or hyphens; starts with a letter.": [
  "영문 소문자로 시작하는 3~40자: 소문자, 숫자, 밑줄, 하이픈 사용 가능.",
  "3–40 ký tự: chữ thường, chữ số, dấu gạch dưới hoặc gạch nối; bắt đầu bằng chữ cái."
 ],
 "At least 12 characters. Share securely with the employee.": [
  "12자 이상으로 설정하고 직원에게 안전하게 전달하세요.",
  "Tối thiểu 12 ký tự. Chia sẻ an toàn với nhân viên."
 ],
 "Add employee": [
  "직원 추가",
  "Thêm nhân viên"
 ],
 "+ Add employee": [
  "+ 직원 추가",
  "+ Thêm nhân viên"
 ],
 "Add employees": [
  "직원 일괄 추가",
  "Thêm nhiều nhân viên"
 ],
 "Add up to 10 employees together. Each account needs its own initial password (minimum 12 characters).": [
  "최대 10명을 한 번에 추가합니다. 각 계정에 초기 비밀번호(12자 이상)를 설정하세요.",
  "Thêm tối đa 10 nhân viên cùng lúc. Mỗi tài khoản cần mật khẩu ban đầu riêng (ít nhất 12 ký tự)."
 ],
 "+ Add another employee": [
  "+ 직원 한 명 더 추가",
  "+ Thêm một nhân viên"
 ],
 "Remove": [
  "제거",
  "Xóa dòng"
 ],
 "Employee": [
  "직원",
  "Nhân viên"
 ],
 "Employee {n}": [
  "직원 {n}",
  "Nhân viên {n}"
 ],
 "Duplicate account IDs in this batch.": [
  "일괄 등록 목록에 중복된 사용자 ID가 있습니다.",
  "Có ID tài khoản trùng trong danh sách này."
 ],
 "{n} employees added.": [
  "직원 {n}명을 추가했습니다.",
  "Đã thêm {n} nhân viên."
 ],
 "Registration completed; review password status.": [
  "등록을 완료했습니다. 비밀번호 상태를 확인하세요.",
  "Đã đăng ký; hãy kiểm tra trạng thái mật khẩu."
 ],
 "Employee registration completed.": [
  "직원 등록을 완료했습니다.",
  "Đã hoàn tất đăng ký nhân viên."
 ],
 "Account created. Review password status before sign-in.": [
  "계정을 생성했습니다. 로그인하기 전에 비밀번호 상태를 확인하세요.",
  "Đã tạo tài khoản. Kiểm tra trạng thái mật khẩu trước khi đăng nhập."
 ],
 "Password reset. Previous sign-ins have been revoked.": [
  "비밀번호를 재설정했습니다. 기존 로그인 세션이 종료되었습니다.",
  "Đã đặt lại mật khẩu. Các phiên đăng nhập trước đã bị thu hồi."
 ],
 "Changes saved.": [
  "변경 사항을 저장했습니다.",
  "Đã lưu thay đổi."
 ],
 "Account enabled.": [
  "계정을 활성화했습니다.",
  "Đã kích hoạt tài khoản."
 ],
 "Account suspended. Existing sign-ins revoked.": [
  "계정을 정지하고 기존 로그인 세션을 종료했습니다.",
  "Đã tạm ngưng tài khoản và thu hồi các phiên đăng nhập."
 ],
 "Active": [
  "활성",
  "Đang hoạt động"
 ],
 "Suspended": [
  "정지",
  "Tạm ngưng"
 ],
 "Password pending": [
  "비밀번호 설정 필요",
  "Chờ thiết lập mật khẩu"
 ],
 "All employees": [
  "전체 직원",
  "Tất cả nhân viên"
 ],
 "Search name or account ID": [
  "이름 또는 사용자 ID 검색",
  "Tìm theo tên hoặc ID tài khoản"
 ],
 "Search employees": [
  "직원 검색",
  "Tìm nhân viên"
 ],
 "Account status": [
  "계정 상태",
  "Trạng thái tài khoản"
 ],
 "All statuses": [
  "전체 상태",
  "Tất cả trạng thái"
 ],
 "All departments": [
  "전체 부서",
  "Tất cả phòng ban"
 ],
 "Activity": [
  "접속 활동",
  "Hoạt động truy cập"
 ],
 "All activity": [
  "전체 접속 상태",
  "Tất cả trạng thái truy cập"
 ],
 "Recently active": [
  "최근 활동",
  "Hoạt động gần đây"
 ],
 "Signed in": [
  "로그인 중",
  "Đã đăng nhập"
 ],
 "No active session": [
  "활성 세션 없음",
  "Không có phiên hiệu lực"
 ],
 "Role": [
  "권한",
  "Vai trò"
 ],
 "All roles": [
  "전체 권한",
  "Tất cả vai trò"
 ],
 "Clear filters": [
  "필터 초기화",
  "Xóa bộ lọc"
 ],
 "Members and departments": [
  "직원 및 부서",
  "Nhân viên và phòng ban"
 ],
 "Manage employee accounts, access, department and current sign-in status.": [
  "직원 계정, 접근 권한, 소속 부서 및 로그인 상태를 관리합니다.",
  "Quản lý tài khoản, quyền truy cập, phòng ban và trạng thái đăng nhập của nhân viên."
 ],
 "Synthetic accounts only. Account registration is available in authenticated password mode.": [
  "시험 계정 전용입니다. 비밀번호 인증 모드에서 계정 등록을 사용할 수 있습니다.",
  "Chỉ dùng tài khoản thử nghiệm. Có thể đăng ký tài khoản trong chế độ xác thực bằng mật khẩu."
 ],
 "Incomplete registrations": [
  "미완료 등록",
  "Đăng ký chưa hoàn tất"
 ],
 "These registrations were interrupted before the domain account was committed. Retry the listed account ID; staged passwords cannot be used.": [
  "계정 등록이 완료되기 전에 중단되었습니다. 해당 사용자 ID로 등록을 재시도하세요. 임시 저장된 비밀번호로는 로그인할 수 없습니다.",
  "Các đăng ký bị gián đoạn trước khi tài khoản được xác lập. Đăng ký lại ID được liệt kê; mật khẩu tạm lưu chưa thể dùng để đăng nhập."
 ],
 "Resume registration": [
  "등록 재개",
  "Tiếp tục đăng ký"
 ],
 "{n} of {total} employees": [
  "전체 {total}명 중 {n}명",
  "{n} trên {total} nhân viên"
 ],
 " · Updated {time} · Refresh for current sign-in and activity.": [
  " · 업데이트 {time} · 최신 접속 상태는 새로고침으로 확인하세요.",
  " · Cập nhật {time} · Làm mới để xem trạng thái đăng nhập và hoạt động hiện tại."
 ],
 "No matching employees": [
  "검색 조건에 맞는 직원이 없습니다.",
  "Không có nhân viên phù hợp"
 ],
 "Try a different search or clear the filters.": [
  "다른 검색어를 입력하거나 필터를 초기화하세요.",
  "Thử từ khóa khác hoặc xóa bộ lọc."
 ],
 "Sign-in status": [
  "로그인 상태",
  "Trạng thái đăng nhập"
 ],
 "Edit profile": [
  "정보 수정",
  "Sửa thông tin"
 ],
 "Edit employee": [
  "직원 정보 수정",
  "Sửa thông tin nhân viên"
 ],
 "Change role": [
  "권한 변경",
  "Thay đổi vai trò"
 ],
 "Suspend": [
  "정지",
  "Tạm ngưng"
 ],
 "Enable": [
  "활성화",
  "Kích hoạt"
 ],
 "Suspend {name}? This revokes existing sign-ins without deleting messages.": [
  "{name} 계정을 정지하시겠습니까? 메시지는 보존되며 기존 로그인 세션은 종료됩니다.",
  "Tạm ngưng tài khoản {name}? Các phiên đăng nhập sẽ bị thu hồi, tin nhắn vẫn được giữ lại."
 ],
 "Enable {name}? A registered password is required.": [
  "{name} 계정을 활성화하시겠습니까? 등록된 비밀번호가 필요합니다.",
  "Kích hoạt tài khoản {name}? Cần có mật khẩu đã đăng ký."
 ],
 "Set password": [
  "비밀번호 설정",
  "Thiết lập mật khẩu"
 ],
 "Reset password": [
  "비밀번호 재설정",
  "Đặt lại mật khẩu"
 ],
 "New password": [
  "새 비밀번호",
  "Mật khẩu mới"
 ],
 "At least 12 characters. All existing sign-ins will be revoked.": [
  "12자 이상으로 설정하세요. 기존 로그인 세션은 모두 종료됩니다.",
  "Tối thiểu 12 ký tự. Tất cả phiên đăng nhập hiện tại sẽ bị thu hồi."
 ],
 "Set password · {name}": [
  "비밀번호 설정 · {name}",
  "Thiết lập mật khẩu · {name}"
 ],
 "{n} session": [
  "세션 {n}개",
  "{n} phiên"
 ],
 "{n} sessions": [
  "세션 {n}개",
  "{n} phiên"
 ],
 "member": [
  "일반 직원",
  "Nhân viên"
 ],
 "org_admin": [
  "조직 관리자",
  "Quản trị tổ chức"
 ],
 "it_admin": [
  "IT 관리자",
  "Quản trị CNTT"
 ],
 "auditor": [
  "감사 담당자",
  "Kiểm toán viên"
 ],
 "super_admin": [
  "최고 관리자",
  "Quản trị cấp cao"
 ],
 "Accounts": [
  "계정 수",
  "Số tài khoản"
 ],
 "Active sessions": [
  "활성 세션",
  "Phiên hiệu lực"
 ],
 "Chats": [
  "채팅방",
  "Phòng trò chuyện"
 ],
 "Messages": [
  "메시지",
  "Tin nhắn"
 ],
 "Schema": [
  "스키마",
  "Lược đồ"
 ],
 "Organization administration · {mode} environment.": [
  "조직 관리 · {mode} 환경",
  "Quản trị tổ chức · Môi trường {mode}"
 ],
 "fixture": [
  "시험",
  "Kiểm thử"
 ],
 "pilot": [
  "파일럿",
  "Thí điểm"
 ],
 "Translation service": [
  "번역 서비스",
  "Dịch vụ dịch thuật"
 ],
 "OpenAI API": ["OpenAI API", "API OpenAI"],
 "Translation API usage and cost": ["번역 API 사용량 및 비용", "Mức sử dụng và chi phí API dịch thuật"],
 "Today — estimated cost": ["오늘 추정 비용", "Chi phí ước tính hôm nay"],
 "This month — estimated cost": ["이번 달 추정 비용", "Chi phí ước tính tháng này"],
 "Provider calls": ["외부 API 호출", "Lượt gọi API"],
 "Unpriced calls": ["비용 미확인 호출", "Lượt gọi chưa tính phí"],
 "Input tokens": ["입력 토큰", "Token đầu vào"],
 "Cached input tokens": ["캐시 입력 토큰", "Token đầu vào đã lưu đệm"],
 "Output tokens": ["출력 토큰", "Token đầu ra"],
 "Daily API usage — last 31 days": ["일별 API 사용량 — 최근 31일", "Mức sử dụng API theo ngày — 31 ngày gần nhất"],
 "Date (Vietnam time)": ["날짜 (베트남 시간)", "Ngày (giờ Việt Nam)"],
 "Estimated cost (USD)": ["추정 비용 (USD)", "Chi phí ước tính (USD)"],
 "API errors": ["API 오류", "Lỗi API"],
 "Cost tracking started: {time}": ["비용 기록 시작: {time}", "Bắt đầu ghi chi phí: {time}"],
 "Cost tracking is inactive. Historical records are shown if available.": ["현재 비용 기록이 중지되어 있습니다. 기존 기록이 있으면 표시합니다.", "Hiện không ghi chi phí. Hiển thị dữ liệu lịch sử nếu có."],
 "Cost tracking is not available. No past costs can be inferred from the translation cache.": ["비용 기록을 사용할 수 없습니다. 번역 캐시로 과거 비용을 추정하지 않습니다.", "Không có dữ liệu chi phí. Không suy ra chi phí quá khứ từ bộ nhớ đệm."],
 "No recorded usage yet.": ["기록된 사용량이 아직 없습니다.", "Chưa có dữ liệu sử dụng."],
 "Recorded usage only. Standard short-context estimates, not the OpenAI invoice. Earlier usage, missing receipts, extra premiums, discounts and taxes are not included.": ["기록된 사용량만 반영한 표준 단문 컨텍스트 추정액이며 OpenAI 청구액은 아닙니다. 수집 이전 비용, 미확인 응답, 추가 요금, 할인 및 세금은 포함하지 않습니다.", "Chỉ tính dữ liệu đã ghi theo giá Standard ngữ cảnh ngắn, không phải hóa đơn OpenAI. Không gồm chi phí trước khi ghi, phản hồi thiếu dữ liệu, phụ phí, chiết khấu và thuế."],
 "Each period may be incomplete: {count} calls have no price or confirmed usage.": ["비용 또는 토큰이 확인되지 않은 호출 {count}건이 있어 기간별 비용이 불완전할 수 있습니다.", "Có {count} lượt gọi chưa xác nhận giá hoặc token; tổng kỳ có thể chưa đầy đủ."],
 "Usage recording errors: {errors}; unrecorded attempts: {attempts}.": ["사용량 기록 오류: {errors}건 · 미기록 호출 시도: {attempts}건.", "Lỗi ghi sử dụng: {errors}; lượt thử chưa ghi: {attempts}."],
 "Standard rates per 1M tokens (USD): input {input}, cached input {cached}, output {output}.": ["표준 요금 (USD / 100만 토큰): 입력 {input}, 캐시 입력 {cached}, 출력 {output}.", "Đơn giá Standard (USD / 1 triệu token): đầu vào {input}, đầu vào đệm {cached}, đầu ra {output}."],
 "Current server session only": ["현재 서버 실행 이후 통계", "Chỉ phiên máy chủ hiện tại"],
 "Refresh usage": ["사용량 새로고침", "Làm mới mức sử dụng"],
 "No priced usage": ["비용 확인 전", "Chưa xác nhận chi phí"],
 "Recorded calls today / this month": ["기록된 호출 (오늘 / 이번 달)", "Lượt gọi đã ghi (hôm nay / tháng này)"],
 "No cost record for earlier dates.": ["기록 시작 이전 날짜의 비용은 확인할 수 없습니다.", "Không có dữ liệu chi phí trước ngày bắt đầu ghi."],
 "Local model — no external API": [
  "로컬 모델 — 외부 API 미사용",
  "Mô hình cục bộ — không dùng API ngoài"
 ],
 "Disabled": [
  "비활성화",
  "Đã tắt"
 ],
 "Requests": [
  "요청",
  "Lượt yêu cầu"
 ],
 "Cache hits": [
  "캐시 적중",
  "Lượt trúng bộ nhớ đệm"
 ],
 "Failures": [
  "실패",
  "Lượt thất bại"
 ],
 "Source characters": [
  "원문 문자 수",
  "Số ký tự nguồn"
 ],
 "Create hierarchical departments and assign employee profiles.": [
  "부서 계층을 구성하고 직원의 소속을 지정합니다.",
  "Tạo hệ thống phòng ban phân cấp và phân công nhân viên."
 ],
 "Create department": [
  "부서 추가",
  "Tạo phòng ban"
 ],
 "Department name": [
  "부서 이름",
  "Tên phòng ban"
 ],
 "Parent department": [
  "상위 부서",
  "Phòng ban cấp trên"
 ],
 "Parent": [
  "상위 부서",
  "Cấp trên"
 ],
 "Rename": [
  "이름 변경",
  "Đổi tên"
 ],
 "Name": [
  "이름",
  "Tên"
 ],
 "Rename department": [
  "부서 이름 변경",
  "Đổi tên phòng ban"
 ],
 "Move": [
  "이동",
  "Di chuyển"
 ],
 "New parent": [
  "새 상위 부서",
  "Phòng ban cấp trên mới"
 ],
 "Move department": [
  "부서 이동",
  "Di chuyển phòng ban"
 ],
 "Delete empty department": [
  "빈 부서 삭제",
  "Xóa phòng ban trống"
 ],
 "Delete {name}?": [
  "{name} 부서를 삭제하시겠습니까?",
  "Xóa phòng ban {name}?"
 ],
 "Latest expiry": [
  "최근 만료 시각",
  "Thời điểm hết hạn muộn nhất"
 ],
 "Time": [
  "일시",
  "Thời gian"
 ],
 "Actor": [
  "작업자",
  "Người thực hiện"
 ],
 "Action": [
  "작업",
  "Thao tác"
 ],
 "Target": [
  "대상",
  "Đối tượng"
 ],
 "Details": [
  "상세 내용",
  "Chi tiết"
 ],
 "employee.create": [
  "직원 등록",
  "Đăng ký nhân viên"
 ],
 "employee.profile": [
  "직원 정보 수정",
  "Sửa thông tin nhân viên"
 ],
 "employee.role": [
  "권한 변경",
  "Thay đổi vai trò"
 ],
 "employee.enabled": [
  "계정 상태 변경",
  "Thay đổi trạng thái tài khoản"
 ],
 "employee.registration.staged": [
  "등록 준비",
  "Chuẩn bị đăng ký"
 ],
 "employee.registration.activated": [
  "등록 활성화",
  "Kích hoạt đăng ký"
 ],
 "employee.password.request": [
  "비밀번호 변경 요청",
  "Yêu cầu đổi mật khẩu"
 ],
 "employee.password.reset": [
  "비밀번호 재설정",
  "Đặt lại mật khẩu"
 ],
 "employee.access.changed": [
  "접근 상태 변경",
  "Thay đổi quyền truy cập"
 ],
 "employee.sessions.revoke": [
  "로그인 세션 종료",
  "Thu hồi phiên đăng nhập"
 ],
 "department.create": [
  "부서 추가",
  "Tạo phòng ban"
 ],
 "department.rename": [
  "부서 이름 변경",
  "Đổi tên phòng ban"
 ],
 "department.move": [
  "부서 이동",
  "Di chuyển phòng ban"
 ],
 "department.delete": [
  "부서 삭제",
  "Xóa phòng ban"
 ],
 "bootstrap": [
  "관리자 초기화",
  "Khởi tạo quản trị viên"
 ],
 "Request failed": [
  "요청을 처리하지 못했습니다.",
  "Không thể xử lý yêu cầu."
 ],
 "Unexpected error. Try again.": [
  "오류가 발생했습니다. 다시 시도하세요.",
  "Đã xảy ra lỗi. Vui lòng thử lại."
 ],
 "Account already exists": [
  "이미 존재하는 계정입니다.",
  "Tài khoản đã tồn tại."
 ],
 "Account creation is limited to a separate pilot database": [
  "계정 등록은 별도의 파일럿 데이터베이스에서만 가능합니다.",
  "Chỉ có thể tạo tài khoản trong cơ sở dữ liệu thí điểm riêng."
 ],
 "Account lifecycle is not yet migrated": [
  "이 환경에서는 계정 관리 기능을 사용할 수 없습니다.",
  "Chưa hỗ trợ quản lý vòng đời tài khoản trong môi trường này."
 ],
 "Account not found": [
  "계정을 찾을 수 없습니다.",
  "Không tìm thấy tài khoản."
 ],
 "Account unavailable": [
  "사용할 수 없는 계정입니다.",
  "Tài khoản không khả dụng."
 ],
 "Add 1 to 10 employees at a time": [
  "한 번에 1~10명을 등록할 수 있습니다.",
  "Chỉ được thêm từ 1 đến 10 nhân viên mỗi lần."
 ],
 "Administrator already initialized": [
  "관리자가 이미 초기화되었습니다.",
  "Quản trị viên đã được khởi tạo."
 ],
 "Administrator permission required; use self-service for your own account": [
  "관리자 권한이 필요합니다. 본인 계정은 개인 설정에서 관리하세요.",
  "Yêu cầu quyền quản trị; hãy quản lý tài khoản của bạn trong phần tự phục vụ."
 ],
 "Department already exists": [
  "이미 존재하는 부서입니다.",
  "Phòng ban đã tồn tại."
 ],
 "Department hierarchy would contain a cycle": [
  "부서 계층에 순환 구조가 생길 수 없습니다.",
  "Cơ cấu phòng ban không được tạo vòng lặp."
 ],
 "Department is not empty": [
  "직원 또는 하위 부서가 있는 부서는 삭제할 수 없습니다.",
  "Không thể xóa phòng ban còn nhân viên hoặc phòng ban con."
 ],
 "Department limit reached": [
  "부서 등록 한도에 도달했습니다.",
  "Đã đạt giới hạn phòng ban."
 ],
 "Department not found": [
  "부서를 찾을 수 없습니다.",
  "Không tìm thấy phòng ban."
 ],
 "Employee not found": [
  "직원을 찾을 수 없습니다.",
  "Không tìm thấy nhân viên."
 ],
 "End the employee’s active call or meeting first": [
  "직원의 진행 중인 통화 또는 회의를 먼저 종료하세요.",
  "Hãy kết thúc cuộc gọi hoặc cuộc họp đang diễn ra của nhân viên trước."
 ],
 "Identity administration is not yet migrated": [
  "이 환경에서는 인증 관리 기능을 사용할 수 없습니다.",
  "Chưa hỗ trợ quản trị xác thực trong môi trường này."
 ],
 "Invalid JSON": [
  "요청 형식이 올바르지 않습니다.",
  "Định dạng yêu cầu không hợp lệ."
 ],
 "Invalid account": [
  "계정 정보가 올바르지 않습니다.",
  "Thông tin tài khoản không hợp lệ."
 ],
 "Invalid account action": [
  "계정 작업이 올바르지 않습니다.",
  "Thao tác tài khoản không hợp lệ."
 ],
 "Invalid account batch": [
  "일괄 등록 목록이 올바르지 않습니다.",
  "Danh sách tài khoản không hợp lệ."
 ],
 "Invalid account fields": [
  "계정 입력 정보가 올바르지 않습니다.",
  "Các trường tài khoản không hợp lệ."
 ],
 "Invalid account state": [
  "계정 상태가 올바르지 않습니다.",
  "Trạng thái tài khoản không hợp lệ."
 ],
 "Invalid credentials": [
  "사용자 ID 또는 비밀번호가 올바르지 않습니다.",
  "ID tài khoản hoặc mật khẩu không đúng."
 ],
 "Invalid department": [
  "부서가 올바르지 않습니다.",
  "Phòng ban không hợp lệ."
 ],
 "Invalid department action": [
  "부서 작업이 올바르지 않습니다.",
  "Thao tác phòng ban không hợp lệ."
 ],
 "Invalid department name": [
  "부서 이름이 올바르지 않습니다.",
  "Tên phòng ban không hợp lệ."
 ],
 "Invalid display name": [
  "표시 이름이 올바르지 않습니다.",
  "Tên hiển thị không hợp lệ."
 ],
 "Invalid employee action": [
  "직원 관리 작업이 올바르지 않습니다.",
  "Thao tác quản lý nhân viên không hợp lệ."
 ],
 "Invalid employee profile": [
  "직원 정보가 올바르지 않습니다.",
  "Thông tin nhân viên không hợp lệ."
 ],
 "Invalid or duplicate account fields": [
  "계정 입력값이 올바르지 않거나 중복되었습니다.",
  "Thông tin tài khoản không hợp lệ hoặc bị trùng."
 ],
 "Invalid parent department": [
  "상위 부서가 올바르지 않습니다.",
  "Phòng ban cấp trên không hợp lệ."
 ],
 "Invalid role change": [
  "권한 변경이 올바르지 않습니다.",
  "Thay đổi vai trò không hợp lệ."
 ],
 "Invalid session action": [
  "세션 작업이 올바르지 않습니다.",
  "Thao tác phiên không hợp lệ."
 ],
 "Last administrator cannot be disabled": [
  "마지막 최고 관리자를 비활성화할 수 없습니다.",
  "Không thể vô hiệu hóa quản trị viên cấp cao cuối cùng."
 ],
 "Login required": [
  "로그인이 필요합니다.",
  "Cần đăng nhập."
 ],
 "Not found": [
  "요청한 항목을 찾을 수 없습니다.",
  "Không tìm thấy mục yêu cầu."
 ],
 "Password must be at least 12 characters": [
  "비밀번호는 12자 이상이어야 합니다.",
  "Mật khẩu phải có ít nhất 12 ký tự."
 ],
 "Registration requires review": [
  "등록 상태를 확인해야 합니다.",
  "Cần kiểm tra lại trạng thái đăng ký."
 ],
 "Session not found": [
  "세션을 찾을 수 없습니다.",
  "Không tìm thấy phiên."
 ],
 "Set the employee password before enabling": [
  "계정을 활성화하기 전에 비밀번호를 설정하세요.",
  "Thiết lập mật khẩu cho nhân viên trước khi kích hoạt."
 ],
 "Too many sessions; sign out or revoke sessions": [
  "로그인 세션이 너무 많습니다. 일부 세션을 종료하세요.",
  "Quá nhiều phiên đăng nhập; hãy đăng xuất hoặc thu hồi phiên."
 ],
 "Try again later": [
  "잠시 후 다시 시도하세요.",
  "Vui lòng thử lại sau."
 ],
 "Use logout all for own sessions": [
  "본인의 세션은 전체 로그아웃으로 종료하세요.",
  "Dùng đăng xuất tất cả để kết thúc các phiên của bạn."
 ],
 "Use sign out for the current session": [
  "현재 세션은 로그아웃으로 종료하세요.",
  "Dùng chức năng đăng xuất cho phiên hiện tại."
 ],
 "Use sign out for your own sessions": [
  "본인의 세션은 로그아웃으로 종료하세요.",
  "Dùng chức năng đăng xuất cho các phiên của bạn."
 ],
 "Failed to fetch": [
  "서버에 연결하지 못했습니다.",
  "Không thể kết nối máy chủ."
 ],
 "Internal error": [
  "서버 오류가 발생했습니다.",
  "Đã xảy ra lỗi máy chủ."
 ],
 "Unknown synthetic user": [
  "알 수 없는 시험 계정입니다.",
  "Tài khoản thử nghiệm không xác định."
 ],
 "Department filter": [
  "부서별 탐색",
  "Duyệt theo phòng ban"
 ],
 "Employee details": [
  "직원 상세 정보",
  "Chi tiết nhân viên"
 ],
 "Credential status": [
  "비밀번호 상태",
  "Trạng thái mật khẩu"
 ],
 "Password configured": [
  "비밀번호 등록 완료",
  "Đã thiết lập mật khẩu"
 ],
 "Password not configured": [
  "비밀번호 미등록",
  "Chưa thiết lập mật khẩu"
 ],
 "Password activation pending": [
  "비밀번호 활성화 대기",
  "Chờ kích hoạt mật khẩu"
 ],
 "Password disabled": [
  "비밀번호 사용 정지",
  "Mật khẩu bị vô hiệu hóa"
 ],
 "Snapshot at {time}": [
  "확인 시각: {time}",
  "Thời điểm kiểm tra: {time}"
 ],
 "Search by name or email":["이름 또는 이메일로 검색","Tìm theo tên hoặc email"],
 "Search by name":["이름으로 검색","Tìm theo tên"],
 "Only work emails from profiles opened on this page are searchable.":["이 페이지에서 연 프로필의 업무 이메일만 검색할 수 있습니다.","Chỉ tìm được email công việc từ hồ sơ đã mở trên trang này."],
 "Clear lookup":["검색 지우기","Xóa tìm kiếm"],
 "No matching content found":["일치하는 콘텐츠가 없습니다","Không tìm thấy nội dung phù hợp"],
 "No employees in this department":["이 부서에 직원이 없습니다","Không có nhân viên trong phòng ban này"],
 "Browse departments": [
  "부서 탐색",
  "Duyệt phòng ban"
 ]
});
const languageKey='dice.ui.language',languageChoices=['system','en','ko','vi'];
function readAdminLanguage(){try{const v=localStorage.getItem(languageKey);return languageChoices.includes(v)?v:'system'}catch{return 'system'}}
let adminLanguage=readAdminLanguage(),pendingLanguage=null;
function uiLanguage(){const value=adminLanguage==='system'?String(navigator.language||'en').split('-')[0]:adminLanguage;return ['ko','vi'].includes(value)?value:'en'}
function adminLocale(){return {en:'en-US',ko:'ko-KR',vi:'vi-VN'}[uiLanguage()]}
function tr(key,vars={}){
 const lang=uiLanguage(),row=Object.hasOwn(adminTranslations,key)?adminTranslations[key]:null;
 const template=lang==='ko'&&row?row[0]:lang==='vi'&&row?row[1]:key;
 return String(template??'').replace(/\{([a-z]+)\}/g,(m,k)=>Object.hasOwn(vars,k)?String(vars[k]):m)
}
function roleName(role){return tr(role)}
function localizedError(message){const key=String(message||'Request failed');return Object.hasOwn(adminTranslations,key)||uiLanguage()==='en'?tr(key):tr('Unexpected error. Try again.')}
function showError(id,error){const e=$(id),key=typeof error==='string'?error:error?.message||'Request failed';e.dataset.errorKey=key;e.textContent=key?localizedError(key):''}
function applyAdminLabels(){
 document.documentElement.lang=uiLanguage();document.title='dice · '+tr('Admin Console');
 for(const e of document.querySelectorAll('[data-i18n]'))e.textContent=tr(e.dataset.i18n);
 for(const e of document.querySelectorAll('[data-i18n-aria]'))e.setAttribute('aria-label',tr(e.dataset.i18nAria));
 for(const e of document.querySelectorAll('[data-error-key]'))e.textContent=e.dataset.errorKey?localizedError(e.dataset.errorKey):'';
 $('admin-language').value=adminLanguage;
 $('feature-search').placeholder=tr('Find a setting');
 if(auth){renderFeatureSearch();setAdminNavCollapsed(navCollapsed);if(page)renderAdminPath(page)}
 $('mode-note').textContent=tr(mode==='fixture'?'Private fixture preview — synthetic test accounts only.':'Isolated pilot account.');
 if(identity&&auth)$('account').textContent=identity.name+' · '+roleName(auth.role)
}
function changeLanguage(value,save=false){
 if(!languageChoices.includes(value))value='system';
 if(save){try{localStorage.setItem(languageKey,value)}catch{}}
 if(busy||document.querySelector('dialog[open]')){pendingLanguage=value;return}
 pendingLanguage=null;adminLanguage=value;applyAdminLabels();
 if(page&&auth)void openPage(page)
}
function flushLanguage(){if(pendingLanguage!==null&&!busy&&!document.querySelector('dialog[open]'))changeLanguage(pendingLanguage)}
const $=id=>document.getElementById(id);
let registrationEnabled=false,projectManagementEnabled=false,projectIntakeEnabled=false,attendanceFixtureEnabled=false;let token='',identity=null,auth=null,mode='fixture',page='',departments=[],busy=false,pageEpoch=0,employeeFilters={query:'',status:'all',department:'all',activity:'all',role:'all'},notice='';
const titles={system:'Overview',employees:'Employees & roles',departments:'Departments',sessions:'Sessions',audit:'Audit log',messenger:'Messenger policies',orggroups:'User groups',orgunits:'Units',orgfields:'Field settings',capacity:'Group capacity exceptions',invitations:'Invitations',roles:'Administrator roles',scoped:'Scoped employees',governance:'Security policies',roomrules:'Room message rules',meetings:'Meeting management',resources:'Resources and reports',taskprojects:'Projects',feedback:'Feedback Center'};
const required={system:'system',employees:'directory',departments:'org',sessions:'sessions',audit:'audit',messenger:'messenger_policy',orggroups:'org_extension',orgunits:'org_extension',orgfields:'org_extension',capacity:'org_group_policy',invitations:'invitations',roles:'role_admin',scoped:'scoped_directory',governance:'governance',roomrules:'governance',meetings:'meeting_admin',resources:'resource_admin',taskprojects:'tasks_admin',feedback:'feedback_admin'};
const has=cap=>auth?.capabilities.includes(cap);
const productPages=['messenger','roomrules','capacity','meetings','taskprojects','feedback'];
const organizationPages=['employees','departments','system','sessions','audit','roles','scoped','governance','resources','invitations','orggroups','orgunits','orgfields'];
const modePages=mode=>mode==='product'?productPages:organizationPages;
const navButtons=()=>[...$('nav').querySelectorAll('[data-page],[data-product-page],[data-org-page]')];
const navPage=b=>b.dataset.page||b.dataset.productPage||b.dataset.orgPage;
const availablePages=mode=>modePages(mode).filter(k=>has(required[k]));
let navCollapsed=false;
function refreshAdminNavigation(){
 $('org-mode').hidden=!availablePages('org').length;
 $('product-mode').hidden=!availablePages('product').length;
 for(const b of navButtons())b.hidden=!has(required[navPage(b)]);
 // Hide empty groups, not individual authorized destinations.
 for(const h of $('nav').querySelectorAll('.nav-section>h2')){
  let child=h.nextElementSibling,visible=false;
  while(child&&child.tagName!=='H2'){if(child.matches('button')&&!child.hidden)visible=true;child=child.nextElementSibling}
  h.hidden=!visible
 }
}
function setAdminNavCollapsed(value){
 navCollapsed=!!value;
 $('console').classList.toggle('admin-nav-collapsed',navCollapsed);
 const b=$('admin-nav-toggle'),label=navCollapsed?'Expand navigation':'Collapse navigation';
 b.setAttribute('aria-expanded',String(!navCollapsed));b.setAttribute('aria-label',tr(label));b.title=tr(label);
 b.textContent=navCollapsed?'›':'‹';
 // Restore menu access from the control; no focusable offscreen elements.
 $('nav').hidden=navCollapsed;
}
function renderAdminPath(next){
 const product=productPages.includes(next),b=navButtons().find(x=>navPage(x)===next);
 const group=b?(()=>{let h=b.previousElementSibling;while(h&&h.tagName!=='H2')h=h.previousElementSibling;return h&&!h.hidden?h.textContent:null})():null;
 $('admin-breadcrumb').textContent=[tr(product?'Product settings':'Organization management'),group,tr(titles[next])].filter(Boolean).join(' / ');
}

const make=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e};
const btn=(label,fn,cls)=>{const b=make('button',tr(label),cls);b.type='button';b.onclick=fn;return b};
// Independent per-tab admin session; no stored password or session extension.
const adminSessionKey='dice.admin.session.v1';
function finishAdminStartup(){
 $('session-startup').hidden=true;
 $('login').hidden=!$('console').hidden
}
function savedAdminSession(){try{const v=sessionStorage.getItem(adminSessionKey);return /^[a-f0-9]{64}$/.test(v||'')?v:''}catch{return ''}}
function saveAdminSession(value){if(mode==='pilot'&&/^[a-f0-9]{64}$/.test(value))try{sessionStorage.setItem(adminSessionKey,value)}catch{}}
function clearSavedAdminSession(){try{sessionStorage.removeItem(adminSessionKey)}catch{}}
async function api(path,data){
 const requestToken=token;
 const r=await fetch(path,{method:data?'POST':'GET',headers:{...(requestToken?{Authorization:'Bearer '+requestToken}:{}),...(data?{'Content-Type':'application/json'}:{})},...(data?{body:JSON.stringify(data)}:{})});
 if(r.status===401&&requestToken&&token===requestToken){clearSavedAdminSession();token='';if(!$('console').hidden)location.reload()}
 const j=await r.json();if(!r.ok)throw Object.assign(Error(j.error||'Request failed'),{status:r.status});return j
}
async function refreshAttendanceAdminEntry(){
 const b=$('attendance-admin-entry'),currentToken=token;
 b.hidden=true;
 if(!identity||(auth?.workplace_attendance!==true&&!attendanceFixtureEnabled))return;
 try{
  const a=await api('/api/workplace/attendance/today');
  if(token!==currentToken||!a.canConfigure||a.employee?.id!==identity?.id)return;
  b.textContent=({ko:'근태 설정',vi:'Cài đặt chấm công',en:'Attendance settings'})[uiLanguage()];
  b.hidden=false;
  b.onclick=async()=>{
   try{
    const latest=await api('/api/workplace/attendance/today');
    if(!latest.canConfigure||latest.employee?.id!==identity?.id){b.hidden=true;return}
    sessionStorage.setItem('dice.attendance.handoff',JSON.stringify({id:identity.id,token}));
    location.assign('/workplace?view=settings&from=admin')
   }catch(e){showError('error',e)}
  }
 }catch{}
}
async function activateAdminSession(accessToken,authenticatedUser=null){
 if(!/^[a-f0-9]{64}$/.test(accessToken||''))throw Error('Login required');
 token=accessToken;auth=await api('/api/me');
 if(!auth.capabilities.length){clearSavedAdminSession();await api('/api/auth/logout',{});token='';throw Error('Administrator permission required')}
 identity=authenticatedUser??(await api('/api/me/profile')).profile;
 if(!identity?.id)throw Error('Login required');
 saveAdminSession(accessToken);
 $('account').textContent=identity.name+' · '+roleName(auth.role);$('signout').hidden=false;$('login').hidden=true;$('console').hidden=false;finishAdminStartup();
 $('admin-modes').hidden=false;refreshAdminNavigation();void refreshAttendanceAdminEntry();
 const requested=new URLSearchParams(location.search).get('page');await openPage(Object.hasOwn(required,requested||'')&&has(required[requested])?requested:Object.keys(required).find(k=>has(required[k])))
}
async function login(user,password){
 if(busy)return;busy=true;showError('login-error','');
 try{const result=await api(mode==='fixture'?'/api/dev/login':'/api/auth/login',mode==='fixture'?{user}:{user,password});await activateAdminSession(result.token,result.user)}
 catch(e){if(e.status===401)clearSavedAdminSession();token='';identity=null;auth=null;showError('login-error',e)}finally{busy=false;$('password').value='';flushLanguage()}
}
async function restoreAdminSession(){
 if(busy||mode!=='pilot')return;
 const stored=savedAdminSession();if(!stored)return;busy=true;
 try{await activateAdminSession(stored)}
 catch(e){if(e.status===401)clearSavedAdminSession();token='';identity=null;auth=null;showError('login-error',e)}
 finally{busy=false;flushLanguage()}
}
function cell(row,value){const c=make('td',typeof value==='string'||typeof value==='number'?String(value):null);if(value instanceof Node)c.append(value);row.append(c);return c}
function table(headers,rows){const outer=make('div',null,'table-scroll'),t=make('table'),head=make('thead'),headerRow=make('tr');for(const h of headers)headerRow.append(make('th',tr(h)));head.append(headerRow);t.append(head);const body=make('tbody');for(const values of rows){const row=make('tr');for(const v of values)cell(row,v);body.append(row)}t.append(body);outer.append(t);return outer}
function auditAction(code){
 const label=code==='feedback.automation.access'?'Feedback automation access changed':code;
 if(label===code&&(uiLanguage()==='en'||!Object.hasOwn(adminTranslations,code)))return code;
 const d=make('div',null,'audit-action');d.append(make('span',tr(label)),make('small',code));return d
}
function actions(...buttons){const d=make('div',null,'row-actions');d.append(...buttons.filter(Boolean));return d}
function fields(list,submit,title){
 $('edit-title').textContent=tr(title);showError('edit-error','');const el=$('edit-fields');el.replaceChildren();
 for(const f of list){const l=make('label',f.literalLabel?f.label:tr(f.label));let i;
  if(f.options){i=make('select');i.multiple=!!f.multiple;if(i.multiple)i.size=Math.min(7,Math.max(3,f.options.length));if(f.required===true)i.required=true;for(const [v,n] of f.options)i.append(new Option(n,v))}
  else{i=make('input');i.type=f.type||'text';i.required=f.required??true;i.maxLength=f.max||100;if(i.type==='password'){i.minLength=12;i.autocomplete='new-password'}}
  i.name=f.name;if(f.multiple){for(const o of i.options)o.selected=(f.value||[]).includes(o.value)}else i.value=f.value??'';if(f.min!==undefined)i.min=f.min;if(f.maxValue!==undefined)i.max=f.maxValue;if(i.type==='number')i.step='any';i.setAttribute('aria-label',f.literalLabel?f.label:tr(f.label));if(f.pattern)i.pattern=f.pattern;if(f.hint){l.append(i,make('span',tr(f.hint),'field-hint'))}else l.append(i);el.append(l)
 }
 $('edit-form').onsubmit=async e=>{e.preventDefault();const b=$('edit-form').querySelector('button[type=submit]');if(b.disabled)return;b.disabled=true;try{const formData=new FormData($('edit-form')),values=Object.fromEntries(formData);for(const f of list)if(f.multiple)values[f.name]=formData.getAll(f.name);const result=await submit(values);if(result?.registration_status)notice=result.registration_status==='ready'?tr('Employee registration completed.'):tr('Account created. Review password status before sign-in.');else if(result?.password_set)notice=tr('Password reset. Previous sign-ins have been revoked.');else notice=tr('Changes saved.');$('edit').close();await openPage(page)}catch(e){showError('edit-error',e)}finally{b.disabled=false}};
 $('edit').showModal();
 return el
}
async function change(path,data,question){if(question&&!confirm(question))return;try{await api(path,data);notice=typeof data.enabled==='boolean'?(data.enabled?tr('Account enabled.'):tr('Account suspended. Existing sign-ins revoked.')):tr('Changes saved.');await openPage(page)}catch(e){showError('error',e)}}
function departmentTree(){
 const root=make('div',null,'org-tree'),seen=new Set();
 function branch(parent,depth){const ul=make('ul');if(depth>32)return ul;for(const d of departments.filter(d=>d.parent_id===parent)){if(seen.has(d.id))continue;seen.add(d.id);const li=make('li');li.append(make('span',d.name));const children=branch(d.id,depth+1);if(children.childElementCount)li.append(children);ul.append(li)}return ul}
 root.append(make('h2',tr('Organization structure')),branch(null,0));if(!departments.length)root.append(make('p',tr('No departments yet.'),'note'));return root
}
function depOptions(){return [['',tr('Unassigned')],...departments.map(d=>{const parts=[d.name],seen=new Set([d.id]);let p=d.parent_id;while(p&&!seen.has(p)){seen.add(p);const a=departments.find(x=>x.id===p);if(!a)break;parts.unshift(a.name);p=a.parent_id}return [d.id,parts.join(' / ')]})]}
async function openSessionEntries(account,refreshOnly=false){
 const dialog=$('session-detail');
 const result=await api('/api/admin/sessions?user_id='+encodeURIComponent(account.id));
 if(page!=='sessions'||refreshOnly&&(!dialog.open||dialog.dataset.account!==account.id))return;
 dialog.dataset.account=account.id;
 $('session-detail-title').textContent=tr('Active sessions · {name}',{name:account.name});
 showError('session-error','');
 const rows=result.entries.map(s=>[s.session_id.slice(0,12),new Date(s.expires_at).toLocaleString(adminLocale()),s.current?tr('Current session'):btn('Revoke session',async()=>{
  if(!confirm(tr('Revoke this sign-in for {name}?',{name:account.name})))return;
  try{
   await api('/api/admin/sessions',{action:'revoke',id:account.id,session_id:s.session_id});
   await openSessionEntries(account,true);
  }catch(e){showError('session-error',e)}
 })]);
 $('session-list').replaceChildren(rows.length?table(['Session ID','Expires','Actions'],rows):make('p',tr('No active sessions.'),'note'));
 if(!dialog.open)dialog.showModal();
}
function sessionActions(account){
 const other=account.id!==identity.id;
 if(typeof account.manageable!=='boolean')return actions(other?btn('Revoke sessions',()=>change('/api/admin/employees',{action:'revoke',id:account.id},tr('Sign out all sessions for {name}?',{name:account.name}))):null);
 if(!account.manageable||!account.active_sessions)return actions();
 const view=btn('View sessions',async()=>{
  try{await openSessionEntries(account)}catch(e){showError('error',e)}
 });
 view.dataset.account=account.id;
 return actions(view,other?btn('Revoke all sessions',()=>change('/api/admin/sessions',{action:'revoke-all',id:account.id},tr('Sign out all sessions for {name}?',{name:account.name}))):null);
}
const accountPattern='[a-z](?:[a-z0-9_]|-){2,39}';
const registrationFields=(id='',name='')=>[
 {name:'id',label:'Account ID',max:40,value:id,pattern:accountPattern,hint:'3–40 lowercase letters, digits, underscores or hyphens; starts with a letter.'},
 {name:'name',label:'Display name',max:80,value:name},
 {name:'department_id',label:'Department',options:depOptions(),value:''},
 {name:'job_title',label:'Job title',required:false,max:100},
 {name:'password',label:'Initial password',type:'password',max:128,hint:'At least 12 characters. Share securely with the employee.'}
];
function addEmployee(id='',name=''){
 fields(registrationFields(id,name),v=>api('/api/admin/employees',{action:'create',...v,department_id:v.department_id||null}),'Add employee')
}
function batchRow(){
 const wrap=make('fieldset',null,'batch-row');wrap.append(make('legend',tr('Employee')));
 for(const f of registrationFields().filter(x=>['id','name','password'].includes(x.name))){
  const l=make('label',tr(f.label)),i=make('input');i.name=f.name;i.required=true;i.maxLength=f.max;i.type=f.type||'text';i.setAttribute('aria-label',tr(f.label));
  if(f.pattern)i.pattern=f.pattern;if(i.type==='password'){i.minLength=12;i.autocomplete='new-password'}
  l.append(i);wrap.append(l)
 }
 wrap.append(btn('Remove',()=>{if($('batch-rows').children.length>1)wrap.remove();updateBatchRows()}));$('batch-rows').append(wrap);updateBatchRows()
}
function updateBatchRows(){
 const rows=[...$('batch-rows').children];rows.forEach((r,i)=>{r.querySelector('legend').textContent=tr('Employee {n}',{n:i+1});r.querySelector('button').disabled=rows.length===1});
 $('batch-more').disabled=rows.length>=10
}
function openBatch(){
 showError('batch-error','');$('batch-rows').replaceChildren();$('batch-department').replaceChildren(...depOptions().map(([id,name])=>new Option(name,id)));
 batchRow();batchRow();$('batch-add').showModal()
}
$('batch-more').onclick=batchRow;$('batch-cancel').onclick=()=>$('batch-add').close();
$('batch-add').onclose=()=>{$('batch-rows').replaceChildren();showError('batch-error','')};
$('batch-form').onsubmit=async e=>{
 e.preventDefault();const submit=$('batch-form').querySelector('button[type=submit]');if(submit.disabled)return;submit.disabled=true;showError('batch-error','');
 try{
  const accounts=[...$('batch-rows').children].map(row=>Object.fromEntries([...row.querySelectorAll('input')].map(input=>[input.name,input.value])));
  for(const row of accounts)row.department_id=$('batch-department').value||null;
  if(new Set(accounts.map(a=>a.id)).size!==accounts.length)throw Error('Duplicate account IDs in this batch.');
  const r=await api('/api/admin/employees',{action:'create-batch',accounts});
  notice=r.registration_status==='ready'?tr('{n} employees added.',{n:r.created.length}):tr('Registration completed; review password status.');
  $('batch-add').close();await openPage('employees')
 }catch(e){showError('batch-error',e)}finally{submit.disabled=false}
};
$('edit').onclose=()=>{$('edit-fields').replaceChildren();showError('edit-error','')};
const statusText={active:'Active',suspended:'Suspended',password_pending:'Password pending'};
const employeeState=p=>p.status|| (p.enabled?'active':'suspended');
const statusBadge=(value,label)=>make('span',tr(label),'status-tag status-'+value);
const canChangeEmployeeDepartment=p=>has('bulk_department')&&(p.id===identity.id||p.role==='member'||auth.role==='super_admin');
function openEmployeeDepartmentEditor(people){
 const chosen=people.map(p=>({id:p.id,expected_department_id:p.department_id??null}));
 if(!chosen.length||!people.every(canChangeEmployeeDepartment))return;
 fields([{name:'department_id',label:'Department',options:[['',tr('Select destination department')],['__unassigned__',tr('Unassigned')],...depOptions().slice(1)],value:'',required:true}],v=>api('/api/admin/employees',{action:'batch-department',members:chosen,department_id:v.department_id==='__unassigned__'?null:v.department_id}),chosen.length===1?'Change department':tr('Change department for {n} employees',{n:chosen.length}))
}
function employeeActionButtons(p){
 const other=p.id!==identity.id,manageable=p.role==='member'||auth.role==='super_admin';
   const edit=(has('accounts')||has('profiles'))&&manageable?btn('Edit profile',()=>fields([{name:'name',label:'Display name',value:p.name,max:80},{name:'department_id',label:'Department',options:depOptions(),value:p.department_id||''},{name:'job_title',label:'Job title',value:p.job_title,required:false}],v=>api('/api/admin/employees',{action:'profile',id:p.id,name:v.name,department_id:v.department_id||null,job_title:v.job_title}),'Edit employee')):null;
   const role=has('roles')&&other&&p.enabled?btn('Role',()=>fields([{name:'role',label:'Role',options:['member','org_admin','it_admin','auditor','super_admin'].map(r=>[r,roleName(r)]),value:p.role}],v=>api('/api/admin/employees',{action:'role',id:p.id,role:v.role}),'Change role')):null;
   const enabled=(p.can_manage_account??(has('accounts')&&other&&manageable))?btn(p.enabled?'Suspend':'Enable',()=>change('/api/admin/employees',{action:'enabled',id:p.id,enabled:!p.enabled},p.enabled?tr('Suspend {name}? This revokes existing sign-ins without deleting messages.',{name:p.name}):tr('Enable {name}? A registered password is required.',{name:p.name})),p.enabled?'danger-text':null):null;
   const reset=p.can_reset_password?btn(p.credential_state==='missing'||p.credential_state==='pending'?'Set password':'Reset password',()=>fields([{name:'password',label:'New password',type:'password',max:128,hint:'At least 12 characters. All existing sign-ins will be revoked.'}],v=>api('/api/admin/employees',{action:'password',id:p.id,password:v.password}),tr('Set password · {name}',{name:p.name}))):null;
 return [edit,role,reset,enabled].filter(Boolean)
}

const memberships=p=>[p.department_id,...(p.secondary_department_ids||[])].filter(Boolean);
const deptName=id=>departments.find(x=>x.id===id)?.name||tr('Unassigned');
let orgPeople=[];
const personOptions=(except=null)=>[['',tr('Not assigned')],...orgPeople.filter(x=>x.id!==except).map(x=>[x.id,x.name+' · '+x.id])];
const enumOptions=xs=>xs.map(x=>[x[0],tr(x[1])]);
const currentFieldValue=(r,f)=>r.values.find(x=>x.field_id===f.id)?.value??null;
function editCustomValue(record,f,target){
 const old=currentFieldValue(record,f);
 const control={name:'value',label:f.name,literalLabel:true,required:false,max:500,value:old??''};
 if(f.kind==='choice')control.options=[['',tr('Not assigned')],...f.options.map(x=>[x,x])];
 else if(f.kind==='number')control.type='number';else if(f.kind==='date')control.type='date';
 fields([control],v=>api('/api/admin/org-field',{action:'value',id:f.id,target,subject_id:record.id,revision:f.revision,expected_value:old,value:v.value===''?null:f.kind==='number'?Number(v.value):v.value}),'Edit value')
}
function appendCustomFields(el,record,target){
 el.replaceChildren();
 for(const f of record.fields){
  const row=make('div',null,'custom-field-row'),text=make('div');text.append(make('strong',f.name),make('small',String(currentFieldValue(record,f)??'—')));
  if(!f.enabled)text.append(make('small',tr('Inactive field')));
  row.append(text);if(f.enabled)row.append(btn('Edit value',()=>editCustomValue(record,f,target)));el.append(row)
 }
 if(!record.fields.length)el.append(make('p',tr('No custom fields configured.'),'note'))
}
function editStaffRecord(r){
 const p=r.record,options=depOptions(),managers=personOptions(r.id);
 fields([
 {name:'alias',label:'Alias',value:p.alias,required:false,max:80},
 {name:'work_email',label:'Work email',value:p.work_email,type:'email',required:false,max:160},
 {name:'employee_number',label:'Employee number',value:p.employee_number,required:false,max:80},
 {name:'start_date',label:'Start date',value:p.start_date||'',type:'date',required:false},
 {name:'manager_id',label:'Direct manager',options:managers,value:p.manager_id||''},
 {name:'dotted_manager_id',label:'Dotted-line manager',options:managers,value:p.dotted_manager_id||''},
 {name:'workforce_type',label:'Workforce type',value:p.workforce_type,required:false,max:80},
 {name:'primary_department_id',label:'Primary department',options,value:r.primary_department_id||''},
 {name:'secondary_department_ids',label:'Secondary departments',options:options.slice(1),multiple:true,value:r.secondary_department_ids}
 ],v=>api('/api/admin/staff-record',{...v,id:r.id,revision:p.revision,expected_primary:r.primary_department_id,expected_secondary:r.secondary_department_ids,primary_department_id:v.primary_department_id||null,manager_id:v.manager_id||null,dotted_manager_id:v.dotted_manager_id||null,start_date:v.start_date||null}),'Edit employee record')
}
// Directory rows omit work email. Index only an explicitly opened, authorized
// profile for the lifetime of its row. Lookup never fetches staff records.
const openedWorkEmails=new WeakMap();
async function loadEmployeeRecord(){
 const s=detailState;if(!s||!has('org_extension')||!has('profiles'))return;
 const id=s.id,person=s.list.find(p=>p.id===id),request=Symbol();
 if(!person||(id!==identity.id&&person.role!=='member'&&auth.role!=='super_admin'))return;
 openedWorkEmails.delete(person);s.recordRequest=request;s.record=null;s.recordError='';s.recordLoading=true;paintEmployeeDetail();
 try{const r=await api('/api/admin/staff-record?user_id='+encodeURIComponent(id));if(detailState!==s||s.id!==id||s.recordRequest!==request||!$('employee-detail').open)return;s.record=r.available?r:null;
  if(r.available&&r.id===id&&has('profiles')&&r.record?.work_email)openedWorkEmails.set(person,r.record.work_email)
 }
 catch(e){if(detailState!==s||s.id!==id||s.recordRequest!==request||!$('employee-detail').open)return;s.recordError=localizedError(e.message)}
 if(detailState===s&&s.id===id&&s.recordRequest===request&&$('employee-detail').open){s.recordLoading=false;paintEmployeeDetail()}
}
function editOrgGroup(g=null){
 const old=g||{id:null,revision:0,name:'',user_ids:[],department_ids:[],group_limit:null};
 fields([{name:'name',label:'Group name',value:old.name,max:80},
 {name:'user_ids',label:'Direct employees',options:personOptions().slice(1),value:old.user_ids,multiple:true},
 {name:'department_ids',label:'Department subtrees',options:depOptions().slice(1),value:old.department_ids,multiple:true},
 {name:'group_limit',label:'Capacity rule',type:'number',min:2,maxValue:100,required:false,value:old.group_limit??''}],
 v=>api('/api/admin/org-group',{action:g?'update':'create',id:old.id,revision:old.revision,name:v.name,user_ids:v.user_ids,department_ids:v.department_ids,group_limit:v.group_limit===''?null:Number(v.group_limit)}),g?'Edit user group':'New user group')
}
function editOrgUnit(u=null){
 const old=u||{id:null,revision:0,name:'',kind:'entity',department_ids:[]};
 fields([{name:'name',label:'Unit name',value:old.name,max:80},...(!u?[{name:'kind',label:'Unit type',options:enumOptions([['entity','Entity'],['region','Region'],['other','Other']]),value:old.kind}]:[]),
 {name:'department_ids',label:'Departments',options:depOptions().slice(1),value:old.department_ids,multiple:true}],
 v=>api('/api/admin/org-unit',{action:u?'update':'create',id:old.id,revision:old.revision,name:v.name,kind:u?old.kind:v.kind,department_ids:v.department_ids}),u?'Edit unit':'New unit')
}
function editOrgField(f=null){
 const old=f||{id:null,revision:0,name:'',target:'employee',kind:'text',options:[],enabled:true};
 const list=[{name:'name',label:'Field name',max:80,value:old.name},
 ...(!f?[{name:'target',label:'Field target',options:enumOptions([['employee','Employee'],['department','Department']]),value:old.target},{name:'kind',label:'Field type',options:enumOptions([['text','Text'],['number','Number'],['date','Date'],['choice','Choice']]),value:old.kind}]:[]),
 ...(!f||f.kind==='choice'?[{name:'options',label:'Options separated by |',required:false,max:4096,value:old.options.join(' | ')}]:[]),
 {name:'enabled',label:'Account status',options:enumOptions([['true','Enabled'],['false','Disabled']]),value:String(old.enabled)}];
 fields(list,v=>{const kind=f?old.kind:v.kind;const options=(v.options||'').split('|').map(x=>x.trim()).filter(Boolean);return api('/api/admin/org-field',{action:f?'update':'create',id:old.id,revision:old.revision,name:v.name,target:f?old.target:v.target,kind,options,enabled:v.enabled==='true'})},f?'Edit field':'New field')
}
function orgCatalogPage(content,r,next){
 if(!r.available){content.append(make('p',tr('Organization extension migration required'),'note'));return}
 if(next==='orggroups'){
  content.append(make('p',tr('Policy groups are not chat groups. Membership follows direct assignments and department subtrees.'),'note'));
  const write=has('org_group_policy');if(write)content.append(btn('New user group',()=>editOrgGroup(),'primary'));else content.append(make('p',tr('Only the super administrator can change capacity rules.'),'note'));
  content.append(table(['Group name','Direct employees','Department subtrees','Effective members','Capacity rule','Actions'],r.groups.map(g=>[g.name,g.user_ids.length,g.department_ids.map(deptName).join(', ')||'—',g.effective_user_ids.length,g.group_limit??tr('Default policy'),actions(write?btn('Edit',()=>editOrgGroup(g)):null,write&&!g.user_ids.length&&!g.department_ids.length&&g.group_limit===null?btn('Delete empty group',()=>change('/api/admin/org-group',{action:'delete',id:g.id,revision:g.revision},tr('Delete {name}?',{name:g.name}))):null)])));return
 }
 if(next==='orgunits'){
  content.append(btn('New unit',()=>editOrgUnit(),'primary'),table(['Unit name','Unit type','Departments','Actions'],r.units.map(u=>[u.name,tr({region:'Region',entity:'Entity',other:'Other'}[u.kind]),u.department_ids.map(deptName).join(', ')||'—',actions(btn('Edit',()=>editOrgUnit(u)),!u.department_ids.length?btn('Delete empty unit',()=>change('/api/admin/org-unit',{action:'delete',id:u.id,revision:u.revision},tr('Delete {name}?',{name:u.name}))):null)])));return
 }
 content.append(make('p',tr('Private administration fields. Not shown in the messenger directory.'),'note'),btn('New field',()=>editOrgField(),'primary'),table(['Field name','Field target','Field type','Account status','Actions'],r.fields.map(f=>[f.name,tr(f.target==='employee'?'Employee':'Department'),tr({text:'Text',number:'Number',date:'Date',choice:'Choice'}[f.kind]),tr(f.enabled?'Enabled':'Disabled'),btn('Edit',()=>editOrgField(f))])))
}
function editRoomCapacity(o=null){
 fields([...(o?[]:[{name:'room_id',label:'Group room ID',max:80}]),{name:'group_limit',label:'Maximum group size',type:'number',min:2,maxValue:100,value:o?.group_limit??100}],v=>api('/api/admin/room-capacity',{room_id:o?.room_id||v.room_id,expected_limit:o?.group_limit??null,group_limit:Number(v.group_limit)}),o?'Edit exception':'Add exception')
}
function renderRoomCapacity(content,r){
 content.append(make('p',tr('Room override takes priority. Otherwise the largest matching owner-group limit wins; if none matches, use the organization default.'),'note'));
 if(!r.available){content.append(make('p',tr('Organization extension migration required'),'note'));return}
 content.append(btn('Add exception',()=>editRoomCapacity(),'primary'),table(['Group room ID','Maximum group size','Actions'],r.overrides.map(o=>[o.room_id,o.group_limit,actions(btn('Edit exception',()=>editRoomCapacity(o)),btn('Remove exception',()=>change('/api/admin/room-capacity',{room_id:o.room_id,expected_limit:o.group_limit,group_limit:null},tr('Remove exception')+'?')))])))
}
// Strict, bounded UTF-8 CSV. No formulas interpreted, no passwords accepted
// in files. Preview is local, while create-batch revalidates on the server.
function parseEmployeeCsv(text,people,ds){
 if(typeof text!=='string'||text.length>65536||text.includes('\u0000'))throw Error('Invalid CSV template or row');
 text=text.replace(/^\uFEFF/,'');const lines=[];let row=[],field='',quoted=false,closed=false,line=1,rowLine=1;
 const rowError=(message,number)=>Object.assign(Error(message),{csvRow:number});
 const add=()=>{row.push(field);field='';closed=false};
 const end=()=>{add();if(row.some(x=>x!==''))lines.push({cells:row,number:rowLine});row=[]};
 for(let i=0;i<text.length;i++){
  const ch=text[i];
  if(ch==='\r'||ch==='\n'){
   const delimiter=ch==='\r'&&text[i+1]==='\n'?ch+text[++i]:ch;
   if(quoted)field+=delimiter;else end();
   line++;if(!quoted)rowLine=line;
   continue
  }
  if(quoted){if(ch==='"'){if(text[i+1]==='"'){field+='"';i++}else{quoted=false;closed=true}}else field+=ch;continue}
  if(closed&&ch!==',')throw rowError('Invalid CSV template or row',rowLine);
  if(ch==='"'){if(field.length||closed)throw rowError('Invalid CSV template or row',rowLine);quoted=true}
  else if(ch===',')add();
  else field+=ch
 }
 if(quoted)throw rowError('Invalid CSV template or row',rowLine);if(field||row.length)end();
 const header=lines.shift();if(JSON.stringify(header?.cells)!==JSON.stringify(['id','name','department_id','job_title'])||lines.length<1||lines.length>10)throw Error('Invalid CSV template or row');
 const known=new Set(people.map(x=>x.id)),depIds=new Set(ds.map(x=>x.id)),used=new Set();
 return lines.map(({cells,number})=>{
  if(cells.length!==4)throw rowError('Invalid CSV template or row',number);const [id,name,dep,title]=cells.map(x=>x.trim());
  if(!/^[a-z][a-z0-9_-]{2,39}$/.test(id)||!name||name.length>80||title.length>100||/[\u0000-\u001f\u007f]/.test(name+title))throw rowError('Invalid CSV template or row',number);
  if(known.has(id)||used.has(id))throw rowError('Duplicate or existing account in CSV',number);used.add(id);
  if(dep&&!depIds.has(dep))throw rowError('Unknown department ID in CSV',number);
  return {id,name,department_id:dep||null,job_title:title}
 })
}

let oneTimeInvitation=null;
function requestInvitation(){
 fields([{name:'account_id',label:'Account ID',max:40,pattern:accountPattern},{name:'name',label:'Display name',max:80},{name:'department_id',label:'Department',options:depOptions(),value:''},{name:'job_title',label:'Job title',required:false,max:100}],
 v=>api('/api/admin/invitations',{action:'request',account_id:v.account_id,name:v.name,department_id:v.department_id||null,job_title:v.job_title}),'New invitation')
}
async function changeInvitation(inv,action,control){
 if(!confirm(tr('Confirm invitation action?')))return;
 control.disabled=true;showError('error','');
 try{
  const r=await api('/api/admin/invitations',{action,id:inv.id,revision:inv.revision});
  if(page!=='invitations')return;
  oneTimeInvitation=r.issued?{link:location.origin+'/join#'+r.issued.token}:null;
  notice=tr('Changes saved.');await openPage('invitations')
 }catch(e){showError('error',e)}finally{control.disabled=false}
}
function renderInvitations(content,r){
 if(!r.available){content.append(make('p',tr('Invitation migration required'),'note'));return}
 content.append(make('p',tr('Invitations are approved before a link is issued. Employees choose their own passwords. Links are delivered manually.'),'note'),btn('New invitation',requestInvitation,'primary'));
 const secret=oneTimeInvitation;oneTimeInvitation=null;
 if(secret){
  const panel=make('section',null,'invitation-link'),value=make('input');
  value.type='text';value.readOnly=true;value.value=secret.link;value.setAttribute('aria-label',tr('Invitation link'));
  const copy=btn('Copy link',async()=>{try{await navigator.clipboard.writeText(value.value);copy.textContent=tr('Link copied')}catch{value.focus();value.select()}});
  panel.append(make('p',tr('Share this one-time link securely. It expires in 24 hours and will not be shown again after refresh.')),value,copy);content.append(panel)
 }
 const states={pending:'Approval pending',approved:'Approved',rejected:'Rejected',revoked:'Revoked',consumed:'Consumed',expired:'Expired'};
 const button=(inv,action,label)=>{const b=btn(label,()=>changeInvitation(inv,action,b));return b};
 content.append(table(['Account ID','Display name','Department','Account status','Expires','Registration status','Actions'],r.invitations.map(inv=>[
 inv.account_id,inv.name,deptName(inv.department_id),tr(states[inv.state]||inv.state),inv.expires_at?new Date(inv.expires_at).toLocaleString(adminLocale()):'—',inv.registration_status?tr(inv.registration_status==='ready'?'Ready':'Review required'):'—',
 actions(inv.state==='pending'?button(inv,'approve','Approve and issue link'):null,inv.state==='pending'?button(inv,'reject','Reject'):null,['approved','expired'].includes(inv.state)?button(inv,'rotate','Rotate link'):null,['pending','approved','expired'].includes(inv.state)?button(inv,'revoke','Revoke invitation'):null)
 ])))
}

let importRows=[],importPeople=[],importEpoch=0;
function openCsvImport(e){importPeople=[...e.employees,...(e.pending_registrations||[])];importRows=[];importEpoch++;$('csv-file').value='';$('csv-preview').replaceChildren();showError('csv-error','');$('csv-submit').disabled=true;$('csv-import').showModal()}
$('csv-template').onclick=()=>{
 const a=make('a'),url=URL.createObjectURL(new Blob(['id,name,department_id,job_title\r\n'],{type:'text/csv;charset=utf-8'}));a.href=url;a.download='dice-employee-import.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
};
$('csv-file').onchange=async()=>{
 const epoch=++importEpoch,file=$('csv-file').files[0];importRows=[];$('csv-preview').replaceChildren();$('csv-submit').disabled=true;showError('csv-error','');
 if(!file)return;
 try{
  if(file.size>65536)throw Error('Invalid CSV template or row');const text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
  if(epoch!==importEpoch||!$('csv-import').open)return;
  importRows=parseEmployeeCsv(text,importPeople,departments);
  const tableRows=importRows.map(r=>{
   const pw=make('input');pw.type='password';pw.required=true;pw.minLength=12;pw.maxLength=128;pw.autocomplete='new-password';pw.dataset.importId=r.id;pw.setAttribute('aria-label',tr('Initial password')+' · '+r.id);
   return [r.id,r.name,deptName(r.department_id),r.job_title,pw]
  });
  const summary=make('p',tr('Selected {n} employees',{n:importRows.length}),'note csv-import-summary');summary.setAttribute('role','status');$('csv-preview').append(summary,table(['Account ID','Display name','Department','Job title','Initial password'],tableRows));$('csv-submit').disabled=false
 }catch(e){
  if(epoch!==importEpoch||!$('csv-import').open)return;
  showError('csv-error',e);
  if(e.csvRow)$('csv-error').textContent=tr('{reason} (CSV row {row})',{reason:localizedError(e.message),row:e.csvRow})
 }
};
$('csv-import-form').onsubmit=async e=>{
 e.preventDefault();const save=$('csv-submit');if(save.disabled||!importRows.length)return;save.disabled=true;$('csv-file').disabled=true;$('csv-cancel').disabled=true;
 try{const passwords=new Map([...$('csv-preview').querySelectorAll('input[data-import-id]')].map(x=>[x.dataset.importId,x.value]));
 const result=await api('/api/admin/employees',{action:'create-batch',accounts:importRows.map(r=>({...r,password:passwords.get(r.id)}))});
 notice=result.registration_status==='ready'?tr('{n} employees added.',{n:result.created.length}):tr('Registration completed; review password status.');$('csv-import').close();await openPage('employees')
 }catch(e){showError('csv-error',e);save.disabled=false}finally{$('csv-file').disabled=false;$('csv-cancel').disabled=false}
};
$('csv-cancel').onclick=()=>$('csv-import').close();
$('csv-import').addEventListener('cancel',e=>{if($('csv-file').disabled)e.preventDefault()});
$('csv-import').addEventListener('close',()=>{importEpoch++;importRows=[];importPeople=[];$('csv-file').value='';$('csv-preview').replaceChildren();$('csv-submit').disabled=true;showError('csv-error','')});

let detailState=null,detailTrigger=null;
function closeDetails(){for(const id of ['employee-detail','department-detail'])if($(id).open)$(id).close()}
function setDetailRows(el,values){el.replaceChildren();for(const [key,val] of values){const item=make('div',null,'detail-field');item.append(make('dt',tr(key)),make('dd',String(val??'—')));el.append(item)}}
function openEmployeeDetails(p,updatedAt,list=[p],trigger=null){
 detailState={list,id:p.id,updatedAt,tab:'basic'};detailTrigger=trigger||document.activeElement;
 paintEmployeeDetail();const dialog=$('employee-detail');if(!dialog.open)dialog.show();dialog.scrollTop=0;$('employee-detail-close').focus();void loadEmployeeRecord()
}
function paintEmployeeDetail(){
 if(!detailState)return;const {list,id,updatedAt,tab}=detailState,index=list.findIndex(x=>x.id===id),p=list[index];if(!p){$('employee-detail').close();return}
 const dialog=$('employee-detail'),data=$('employee-detail-fields');
 const state=employeeState(p),credential={ready:'Password configured',missing:'Password not configured',pending:'Password activation pending',disabled:'Password disabled'}[p.credential_state];
 const values=[
  ['Account ID',p.id],['Display name',p.name],
  ['Department',departments.find(d=>d.id===p.department_id)?.name||tr('Unassigned')],
  ['Job title',p.job_title||'—'],['Role',roleName(p.role)],
  ['Account status',tr(statusText[state])],
  ['Credential status',credential?tr(credential):'—'],
  ['Sign-in status',Object.hasOwn(p,'active_sessions')?tr(p.recently_active?'Recently active':p.active_sessions?'Signed in':'No active session'):'—'],
  ['Active sessions',p.active_sessions??'—'],
  ['Latest expiry',p.latest_expiry?new Date(p.latest_expiry).toLocaleString(adminLocale()):'—']
 ];
 const summary=$('employee-detail-summary'),avatar=make('span',Array.from(p.name||p.id)[0]?.toUpperCase(),'employee-avatar'),text=make('div');
 text.append(make('strong',p.name),make('small',p.id),statusBadge(state,statusText[state]));summary.replaceChildren(avatar,text);
 const menu=$('employee-more-actions'),more=$('employee-more'),buttons=employeeActionButtons(p);
 const sameMenuEmployee=menu.dataset.employeeId===p.id,wasOpen=sameMenuEmployee&&!menu.hidden,menuHadFocus=menu.contains(document.activeElement),focusedLabel=menuHadFocus?document.activeElement.textContent:null;
 if(canChangeEmployeeDepartment(p))buttons.unshift(btn('Change department',()=>openEmployeeDepartmentEditor([p])));
 if(detailState.record)buttons.push(btn('Edit employee record',()=>editStaffRecord(detailState.record)));
 menu.replaceChildren(...buttons);menu.dataset.employeeId=p.id;menu.hidden=!wasOpen||!buttons.length;more.hidden=!buttons.length;more.setAttribute('aria-expanded',String(!menu.hidden));
 if(menuHadFocus&&wasOpen){const replacement=buttons.find(b=>b.textContent===focusedLabel);if(!menu.hidden&&replacement)replacement.focus({preventScroll:true});else if(!more.hidden)more.focus({preventScroll:true});else $('employee-detail-close').focus({preventScroll:true})}
 for(const b of buttons){const invoke=b.onclick;b.onclick=()=>{closeEmployeeMore({restoreFocus:true});invoke()}}

 const tabRows=tab==='job'?values.slice(2,4):tab==='access'?values.slice(4):tab==='custom'?[]:values.slice(0,6);
 const r=detailState.record,extra=$('employee-detail-actions'),empty=$('employee-detail-empty');extra.replaceChildren();empty.hidden=true;
 if(r&&tab==='basic')tabRows.push(['Alias',r.record.alias||'—'],['Work email',r.record.work_email||'—'],['Employee number',r.record.employee_number||'—']);
 if(r&&tab==='job')tabRows.push(['Secondary departments',r.secondary_department_ids.map(deptName).join(', ')||'—'],['Start date',r.record.start_date||'—'],['Direct manager',orgPeople.find(x=>x.id===r.record.manager_id)?.name||'—'],['Dotted-line manager',orgPeople.find(x=>x.id===r.record.dotted_manager_id)?.name||'—'],['Workforce type',r.record.workforce_type||'—']);
 setDetailRows(data,tabRows);
 if(tab==='custom'&&r)appendCustomFields(extra,r,'employee');
 else if(tab==='custom'||(tab==='job'||tab==='basic')&&detailState.recordLoading){empty.hidden=false;empty.textContent=detailState.recordLoading?tr('Loading organization record…'):detailState.recordError||tr('Custom fields are not configured in this version.')}
 if(r&&(tab==='basic'||tab==='job'))extra.append(btn('Edit employee record',()=>editStaffRecord(r)));
 $('employee-detail-time').textContent=tr('Snapshot at {time}',{time:updatedAt.toLocaleString(adminLocale())});
 $('employee-prev').disabled=index<=0;$('employee-next').disabled=index>=list.length-1;
 for(const b of $('employee-detail-tabs').querySelectorAll('button')){b.setAttribute('aria-selected',String(b.dataset.detailTab===tab));b.classList.toggle('active',b.dataset.detailTab===tab);b.tabIndex=b.dataset.detailTab===tab?0:-1}
 $('employee-detail-panel').setAttribute('aria-labelledby','employee-tab-'+tab)
}
function stepDetail(n){if(!detailState)return;const i=detailState.list.findIndex(x=>x.id===detailState.id)+n;if(i>=0&&i<detailState.list.length){detailState.id=detailState.list[i].id;detailState.record=null;detailState.recordError='';detailState.recordLoading=false;paintEmployeeDetail();$('employee-detail').scrollTop=0;const control=$(n<0?'employee-prev':'employee-next');if(control.disabled)$(n<0?'employee-next':'employee-prev').focus({preventScroll:true});void loadEmployeeRecord()}}
$('employee-prev').onclick=()=>stepDetail(-1);$('employee-next').onclick=()=>stepDetail(1);
for(const b of $('employee-detail-tabs').querySelectorAll('button'))b.onclick=()=>{if(detailState){detailState.tab=b.dataset.detailTab;paintEmployeeDetail()}};
function closeEmployeeMore({restoreFocus=false}={}){
 const menu=$('employee-more-actions'),more=$('employee-more');menu.hidden=true;more.setAttribute('aria-expanded','false');if(restoreFocus&&!more.hidden)more.focus({preventScroll:true})
}
$('employee-more').onclick=()=>{const menu=$('employee-more-actions');if(!menu.hidden){closeEmployeeMore({restoreFocus:true});return}menu.hidden=false;$('employee-more').setAttribute('aria-expanded','true');menu.querySelector('button')?.focus()};
$('employee-more-actions').onkeydown=e=>{
 const buttons=[...$('employee-more-actions').querySelectorAll('button:not(:disabled)')],i=buttons.indexOf(document.activeElement);if(i<0||!buttons.length)return;
 const next=e.key==='ArrowDown'?(i+1)%buttons.length:e.key==='ArrowUp'?(i+buttons.length-1)%buttons.length:e.key==='Home'?0:e.key==='End'?buttons.length-1:-1;
 if(next>=0){e.preventDefault();buttons[next].focus()}
};
$('employee-detail').addEventListener('pointerdown',e=>{if(!$('employee-more-actions').hidden&&!e.target.closest('.drawer-options'))closeEmployeeMore()});
$('employee-detail-tabs').onkeydown=e=>{
 const tabs=[...$('employee-detail-tabs').querySelectorAll('button')],index=tabs.indexOf(document.activeElement);if(index<0)return;
 const next=e.key==='ArrowRight'?(index+1)%tabs.length:e.key==='ArrowLeft'?(index+tabs.length-1)%tabs.length:e.key==='Home'?0:e.key==='End'?tabs.length-1:-1;
 if(next>=0){e.preventDefault();tabs[next].click();tabs[next].focus()}
};

$('employee-detail-close').onclick=()=>$('employee-detail').close();
$('employee-detail').addEventListener('close',()=>{if($('employee-detail').open)return;const originId=detailTrigger?.dataset.employeeId;detailState=null;$('employee-detail-fields').replaceChildren();$('employee-detail-actions').replaceChildren();$('employee-more-actions').replaceChildren();delete $('employee-more-actions').dataset.employeeId;closeEmployeeMore();const replacement=originId?[...document.querySelectorAll('.employee-detail-link')].find(b=>b.dataset.employeeId===originId):null;const target=detailTrigger?.isConnected?detailTrigger:replacement;if(target)target.focus({preventScroll:true});detailTrigger=null});
$('department-detail-close').onclick=()=>$('department-detail').close();
for(const id of ['employee-detail','department-detail'])$(id).addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();if(id==='employee-detail'&&!$('employee-more-actions').hidden){closeEmployeeMore({restoreFocus:true});return}$(id).close()}});
function openDepartmentDetail(d,people,ds){
 const children=new Set([d.id]);for(let i=0;i<ds.length;i++){let grew=false;for(const x of ds)if(children.has(x.parent_id)&&!children.has(x.id)){children.add(x.id);grew=true}if(!grew)break}
 setDetailRows($('department-detail-fields'),[['Department name',d.name],['Department ID',d.id],['Parent department',ds.find(p=>p.id===d.parent_id)?.name||tr('Root')],['Direct members',people.filter(p=>memberships(p).includes(d.id)).length],['Members in subtree',people.filter(p=>memberships(p).some(id=>children.has(id))).length],['Subdepartments',ds.filter(x=>x.parent_id===d.id).length]]);
 $('department-detail-actions').replaceChildren(
  btn('Rename',()=>fields([{name:'name',label:'Name',value:d.name,max:80}],v=>api('/api/admin/departments',{action:'rename',id:d.id,name:v.name}),'Rename department')),
  btn('Move',()=>fields([{name:'parent_id',label:'New parent',options:[['',tr('Root')],...depOptions().slice(1).filter(([id])=>!children.has(id))],value:d.parent_id||''}],v=>api('/api/admin/departments',{action:'move',id:d.id,parent_id:v.parent_id||null}),'Move department'))
 );
 const dialog=$('department-detail');dialog.dataset.department=d.id;if(!dialog.open)dialog.show();$('department-detail-close').focus();
 if(has('org_extension'))void (async()=>{try{const r=await api('/api/admin/department-record?department_id='+encodeURIComponent(d.id));if(dialog.open&&dialog.dataset.department===d.id&&r.available){const section=make('div',null,'department-custom');appendCustomFields(section,r,'department');$('department-detail-actions').append(section)}}catch(e){if(dialog.open&&dialog.dataset.department===d.id)$('department-detail-actions').append(make('p',localizedError(e.message),'note'))}})()
}
function employeeManager(content,e){
 const rows=e.employees;orgPeople=rows;const updatedAt=new Date(),selected=new Set(),canBatch=has('bulk_department');
 const overview=make('div',null,'employee-overview');
 const metrics=[['all','All employees',rows.length],['active','Active',rows.filter(p=>employeeState(p)==='active').length],['password_pending','Password pending',rows.filter(p=>employeeState(p)==='password_pending').length],['suspended','Suspended',rows.filter(p=>employeeState(p)==='suspended').length]];
 for(const [value,label,n] of metrics){
  const card=btn('',()=>{employeeFilters.status=value;filterStatus.value=value;render()},'employee-metric');card.dataset.status=value;card.append(make('span',tr(label)),make('strong',String(n)));overview.append(card)
 }
 const tool=make('div',null,'toolbar employee-tools'),search=make('input');
 search.type='search';search.placeholder=tr('Search name or account ID');search.setAttribute('aria-label',tr('Search employees'));search.value=employeeFilters.query;search.oninput=()=>{employeeFilters.query=search.value;render()};
 const select=(label,key,options)=>{
  const el=make('select');el.setAttribute('aria-label',tr(label));
  for(const [v,n] of options)el.append(new Option(key==='department'&&v!=='all'&&v!=='unassigned'||key==='role'&&v!=='all'?n:tr(n),v));el.value=employeeFilters[key];if(!el.value)el.value='all';employeeFilters[key]=el.value;
  el.onchange=()=>{employeeFilters[key]=el.value;render()};return el
 };
 const filterStatus=select('Account status','status',[['all','All statuses'],['active','Active'],['password_pending','Password pending'],['suspended','Suspended']]);
 const filterDepartment=select('Department','department',[['all','All departments'],['unassigned','Unassigned'],...depOptions().slice(1)]);
 const filterActivity=select('Activity','activity',[['all','All activity'],['recent','Recently active'],['signed_in','Signed in'],['no_session','No active session']]);
 const filterRole=select('Role','role',[['all','All roles'],...['member','org_admin','it_admin','auditor','super_admin'].map(r=>[r,roleName(r)])]);
 tool.append(search,filterStatus,filterDepartment,filterRole);
 if(rows.some(p=>Object.hasOwn(p,'active_sessions')))tool.append(filterActivity);
 const clear=btn('Clear filters',()=>{employeeFilters={query:'',status:'all',department:'all',activity:'all',role:'all'};search.value='';for(const el of [filterStatus,filterDepartment,filterActivity,filterRole])el.value='all';render()});tool.append(clear);
 const top=make('div',null,'employee-header'),heading=make('div');heading.append(make('h2',tr('Members and departments')),make('p',tr('Manage employee accounts, access, department and current sign-in status.'),'note'));top.append(heading);
 if(has('accounts')&&mode==='pilot'){const controls=make('div',null,'employee-commands');controls.append(btn('Import employees',()=>openCsvImport(e)),btn('Add employees',openBatch),btn('+ Add employee',()=>addEmployee(),'primary'));top.append(controls)}
 const result=make('div',null,'employee-results'),counter=make('p',null,'note employee-count'),resultCount=make('span');
 resultCount.setAttribute('role','status');
 counter.append(resultCount,make('span',tr(' · Updated {time} · Refresh for current sign-in and activity.',{time:updatedAt.toLocaleTimeString(adminLocale())}),'employee-updated'));
 const selection=make('div',null,'batch-selection'),selectionCount=make('span'),batchMove=btn('Change department',()=>{
  openEmployeeDepartmentEditor(rows.filter(p=>selected.has(p.id)))
 });const clearSelection=btn('Clear selection',()=>{selected.clear();syncSelection()});selectionCount.setAttribute('role','status');selection.append(selectionCount,batchMove,clearSelection);selection.hidden=!canBatch;
 const eligible=canChangeEmployeeDepartment;
 let rowChecks=[],headerCheck=null,visibleEligible=[];
 function syncSelection(){
  selectionCount.textContent=tr('Selected {n} employees',{n:selected.size});batchMove.disabled=clearSelection.disabled=selected.size===0;
  for(const [p,c] of rowChecks){c.checked=selected.has(p.id);c.disabled=!c.checked&&selected.size>=100}
  if(headerCheck){const n=visibleEligible.filter(p=>selected.has(p.id)).length;headerCheck.checked=n>0&&n===visibleEligible.length;headerCheck.indeterminate=n>0&&n<visibleEligible.length;headerCheck.disabled=!visibleEligible.length||(!headerCheck.checked&&selected.size+visibleEligible.filter(p=>!selected.has(p.id)).length>100)}
 }
 const workspace=make('div',null,'employee-workspace'),tree=make('section',null,'employee-departments'),treeHeading=make('h3',tr('Browse departments')),treeBody=make('div',null,'employee-department-list');
 const lookup=make('input'),lookupBar=make('div',null,'employee-lookup'),matches=make('div',null,'employee-lookup-results');
 const emailAccess=has('profiles')&&has('org_extension');
 lookup.type='search';lookup.autocomplete='off';lookup.placeholder=tr(emailAccess?'Search by name or email':'Search by name');
 lookup.setAttribute('aria-label',lookup.placeholder);
 matches.id='employee-lookup-results';matches.hidden=true;lookup.setAttribute('aria-controls',matches.id);
 const lookupStatus=make('div',null,'note');lookupStatus.setAttribute('role','status');
 const resetLookup=()=>{lookup.value='';showMatches();lookup.focus()};
 const clearLookup=btn('',resetLookup);clearLookup.textContent='×';clearLookup.setAttribute('aria-label',tr('Clear lookup'));clearLookup.hidden=true;
 function showMatches(){
  const q=lookup.value.trim().normalize().toLowerCase();
  clearLookup.hidden=!lookup.value;treeHeading.hidden=treeBody.hidden=!!q;matches.hidden=!q;
  matches.replaceChildren();lookupStatus.textContent='';
  if(!q)return;
  const found=rows.filter(p=>p.name.normalize().toLowerCase().includes(q)||(emailAccess&&openedWorkEmails.get(p)?.toLowerCase().includes(q)));
  lookupStatus.textContent=found.length?tr('{n} of {total} employees',{n:found.length,total:rows.length}):tr('No matching content found');
  for(const p of found){
   const hit=btn('',()=>openEmployeeDetails(p,updatedAt,found,hit),'employee-lookup-hit');
   hit.dataset.employeeId=p.id;hit.append(make('strong',p.name),make('small',p.id));matches.append(hit)
  }
 }
 lookup.oninput=showMatches;
 lookup.onkeydown=e=>{if(e.key==='Escape'&&!e.isComposing&&lookup.value){e.preventDefault();resetLookup()}};
 lookupBar.append(lookup,clearLookup);tree.append(lookupBar);
 if(emailAccess){
  const hint=make('p',tr('Only work emails from profiles opened on this page are searchable.'),'note');
  hint.id='employee-lookup-hint';lookup.setAttribute('aria-describedby',hint.id);tree.append(hint)
 }
 const memberPane=make('div',null,'employee-member-pane');tree.append(lookupStatus,matches,treeHeading,treeBody);memberPane.append(tool,result);workspace.append(tree,memberPane);
 const treeButtons=[],treeRows=[],collapsedDepartments=new Set();
 const childSet=id=>{
  const ids=new Set([id]);for(let i=0;i<departments.length;i++){let grew=false;for(const d of departments)if(ids.has(d.parent_id)&&!ids.has(d.id)){ids.add(d.id);grew=true}if(!grew)break}return ids
 };
 const addTreeButton=(id,label,depth,n,ancestors=[])=>{
  const row=make('div',null,'employee-department-row'),b=btn('',()=>{employeeFilters.department=id;filterDepartment.value=id;render()},'employee-department-button');
  b.dataset.department=id;row.style.paddingInlineStart=(Math.min(depth,8)*12)+'px';
  const children=departments.some(d=>d.parent_id===id),toggle=children?btn('',()=>{collapsedDepartments.has(id)?collapsedDepartments.delete(id):collapsedDepartments.add(id);syncTree()},'employee-tree-toggle'):make('span',null,'employee-tree-spacer');
  if(children){toggle.dataset.departmentToggle=id;toggle.setAttribute('aria-label',tr('Department')+' / '+label)}
  b.append(make('span',label),make('small',String(n)));row.append(toggle,b);treeBody.append(row);treeButtons.push(b);treeRows.push({id,ancestors,row,toggle:children?toggle:null});
 };
 function syncTree(){for(const r of treeRows){r.row.hidden=r.ancestors.some(id=>collapsedDepartments.has(id));if(r.toggle){const open=!collapsedDepartments.has(r.id);r.toggle.textContent=open?'⌄':'›';r.toggle.setAttribute('aria-expanded',String(open))}}}
 addTreeButton('all',tr('All departments'),0,rows.length);
 const treeSeen=new Set();
 function addDepartmentBranch(parent,depth,ancestors=[]){
  if(depth>32)return;
  for(const d of departments.filter(d=>d.parent_id===parent)){
   if(treeSeen.has(d.id))continue;treeSeen.add(d.id);const ids=childSet(d.id);
   addTreeButton(d.id,d.name,depth,rows.filter(p=>memberships(p).some(id=>ids.has(id))).length,ancestors);addDepartmentBranch(d.id,depth+1,[...ancestors,d.id])
  }
 }
 addDepartmentBranch(null,1);
 addTreeButton('unassigned',tr('Unassigned'),0,rows.filter(p=>!memberships(p).length).length);
 treeBody.setAttribute('role','group');treeBody.setAttribute('aria-label',tr('Department filter'));syncTree();
 const meta=make('div',null,'employee-meta');meta.append(overview,counter,selection);content.append(top,meta);
 if(mode==='fixture')content.append(make('p',tr('Synthetic accounts only. Account registration is available in authenticated password mode.'),'note'));
 if(e.pending_registrations?.length){
  const pending=make('section',null,'pending-registration');pending.append(make('h3',tr('Incomplete registrations')),make('p',tr('These registrations were interrupted before the domain account was committed. Retry the listed account ID; staged passwords cannot be used.'),'note'));
  for(const p of e.pending_registrations){const row=make('div',null,'pending-row');row.append(make('span',p.name+' · '+p.id),btn('Resume registration',()=>addEmployee(p.id,p.name)));pending.append(row)}
  content.append(pending)
 }
 content.append(workspace);
 function render(){
  const q=employeeFilters.query.trim().toLowerCase(),dep=employeeFilters.department;
  const descendants=dep==='all'||dep==='unassigned'?null:childSet(dep);
  const departmentRows=dep==='all'?rows:rows.filter(p=>dep==='unassigned'?!memberships(p).length:memberships(p).some(id=>descendants.has(id)));
  const visible=departmentRows.filter(p=>(!q||[p.name,p.id,p.job_title].some(x=>String(x||'').toLowerCase().includes(q)))&&(employeeFilters.status==='all'||employeeState(p)===employeeFilters.status)&&(employeeFilters.role==='all'||p.role===employeeFilters.role)&&(employeeFilters.activity==='all'||employeeFilters.activity==='recent'&&p.recently_active||employeeFilters.activity==='signed_in'&&p.active_sessions>0||employeeFilters.activity==='no_session'&&!(p.active_sessions>0)));
  const countText=tr('{n} of {total} employees',{n:visible.length,total:rows.length});
  if(resultCount.textContent!==countText)resultCount.textContent=countText;
  for(const c of overview.children){const selected=c.dataset.status===employeeFilters.status;c.classList.toggle('selected',selected);c.setAttribute('aria-pressed',String(selected))}
  for(const b of treeButtons){const selected=b.dataset.department===employeeFilters.department;b.classList.toggle('selected',selected);b.setAttribute('aria-pressed',String(selected))}
  const visibleIds=new Set(visible.map(p=>p.id));for(const id of selected)if(!visibleIds.has(id))selected.delete(id);
  if(detailState&&$('employee-detail').open&&!matches.contains(detailTrigger)){if(!visibleIds.has(detailState.id))$('employee-detail').close();else{detailState.list=visible;paintEmployeeDetail()}}
  visibleEligible=visible.filter(eligible);rowChecks=[];headerCheck=null;
  if(!visible.length){
   syncSelection();const empty=make('div',null,'employee-empty');
   if(descendants&&!departmentRows.length)empty.append(make('h3',tr('No employees in this department')));
   else empty.append(make('h3',tr('No matching employees')),make('p',tr('Try a different search or clear the filters.'),'note'));
   result.replaceChildren(empty);return
  }
  const employeeTable=table(['Employee','Department','Job title','Role','Account status','Sign-in status','Actions'],visible.map(p=>{

   const user=make('div',null,'employee-identity'),avatar=make('span',Array.from(p.name||p.id)[0]?.toUpperCase(),'employee-avatar'),name=make('div');const detailBtn=btn('Details',()=>openEmployeeDetails(p,updatedAt,visible,detailBtn),'employee-detail-link');detailBtn.dataset.employeeId=p.id;name.append(make('strong',p.name),make('small',p.id),detailBtn);
   if(canBatch){const c=make('input');c.type='checkbox';c.className='member-check';c.setAttribute('aria-label',tr('Select {name}',{name:p.name}));c.disabled=!eligible(p);c.onchange=()=>{if(c.checked&&selected.size<100)selected.add(p.id);else selected.delete(p.id);syncSelection()};if(eligible(p))rowChecks.push([p,c]);user.append(c)}
   user.append(avatar,name);
   const state=employeeState(p),activity=Object.hasOwn(p,'active_sessions')?make('div',null,'employee-activity'):make('span','—');
   if(Object.hasOwn(p,'active_sessions')){activity.append(statusBadge(p.recently_active?'recent':p.active_sessions?'signed':'idle',p.recently_active?'Recently active':p.active_sessions?'Signed in':'No active session'));if(p.active_sessions>0)activity.append(make('small',tr(p.active_sessions===1?'{n} session':'{n} sessions',{n:p.active_sessions})))}
   return [user,memberships(p).map(deptName).join(', ')||tr('Unassigned'),p.job_title||'—',roleName(p.role),statusBadge(state,tr(statusText[state])),activity,actions(...employeeActionButtons(p))]
  }));employeeTable.classList.add('employee-table');result.replaceChildren(employeeTable);
  if(canBatch){headerCheck=make('input');headerCheck.type='checkbox';headerCheck.className='member-check';headerCheck.setAttribute('aria-label',tr('Select visible employees'));headerCheck.onchange=()=>{if(headerCheck.checked){if(selected.size+visibleEligible.filter(p=>!selected.has(p.id)).length<=100)for(const p of visibleEligible)selected.add(p.id)}else for(const p of visibleEligible)selected.delete(p.id);syncSelection()};const h=employeeTable.querySelector('th');h.prepend(headerCheck)}
  syncSelection()
 }
 render()
}
function activateMode(next){
 const product=productPages.includes(next);$('org-nav').hidden=product;$('product-nav').hidden=!product;
 $('org-mode').setAttribute('aria-pressed',String(!product));$('product-mode').setAttribute('aria-pressed',String(product));
 renderAdminPath(next);setAdminNavCollapsed(navCollapsed);
}
const featureAliases={
 employees:['Member','Members and departments','Account','구성원','직원','Thành viên','Nhân viên'],
 departments:['Department','Organization structure','부서','조직도','Phòng ban','Cơ cấu tổ chức'],
 system:['Organization Overview','조직 개요','Tổng quan tổ chức'],
 roles:['Administrator Permissions','관리자 권한','Quyền quản trị viên'],
 orgfields:['Field Settings','Custom fields','사용자 정의 필드','Trường tùy chỉnh'],
 governance:['Account Security','Member Permissions','Data Security','계정 보안','개인정보 보호','Bảo mật tài khoản','Quyền thành viên'],
 audit:['Audit','감사','Kiểm toán'],
 messenger:['Group Permissions','Message Permissions','메시지 권한','Quyền tin nhắn'],
 meetings:['Video Meetings','회의','Cuộc họp video'],
 resources:['Storage Overview','Data Overview','저장 공간','Dung lượng lưu trữ']
};
const foldFeatureSearch=v=>v.normalize('NFKD').replace(/\p{M}/gu,'').toLocaleLowerCase();
function renderFeatureSearch(){
 const q=foldFeatureSearch($('feature-search').value.trim()),box=$('feature-results');
 box.replaceChildren();box.hidden=!q||!auth;if(box.hidden)return;
 for(const [id,label] of Object.entries(titles))if(has(required[id])&&[label,tr(label),...(featureAliases[id]??[])].some(v=>foldFeatureSearch(v).includes(q))){
  const b=btn(label,()=>{closeFeatureSearch();void openPage(id);$('page-title').focus({preventScroll:true})});b.dataset.resultPage=id;
  const group=make('small',tr(productPages.includes(id)?'Product settings':'Organization management'),'feature-result-group');
  b.append(group);box.append(b)
 }
 if(!box.children.length)box.append(make('p',tr('No matching settings'),'note'))
}
function closeFeatureSearch({focus=false}={}){
 $('feature-search').value='';renderFeatureSearch();if(focus)$('feature-search').focus()
}
$('feature-search').oninput=renderFeatureSearch;
$('feature-search-wrap').addEventListener('keydown',e=>{
 const results=[...$('feature-results').querySelectorAll('button')],i=results.indexOf(document.activeElement);
 if(e.key==='Escape'&&!$('feature-results').hidden){e.preventDefault();closeFeatureSearch({focus:true});return}
 if(e.key==='Enter'&&e.target===$('feature-search')&&results.length){e.preventDefault();results[0].click();return}
 if(['ArrowDown','ArrowUp','Home','End'].includes(e.key)&&results.length&&!$('feature-results').hidden){
  e.preventDefault();const n=e.key==='Home'?0:e.key==='End'?results.length-1:e.key==='ArrowDown'?Math.min(results.length-1,i+1):i<0?results.length-1:i-1;
  (n<0?$('feature-search'):results[n]).focus()
 }
});
document.addEventListener('pointerdown',e=>{if(!$('feature-search-wrap').contains(e.target))closeFeatureSearch()});
$('admin-nav-toggle').onclick=()=>setAdminNavCollapsed(!navCollapsed);
$('org-mode').onclick=()=>openPage(availablePages('org')[0]);
$('product-mode').onclick=()=>openPage(availablePages('product')[0]);
function renderMessengerPolicy(content,result){
 const p=result.policy;const form=make('form',null,'policy-form'),box=make('section',null,'policy-section');
 box.append(make('h2',tr('Organization-wide defaults')),make('p',tr(has('org_group_policy')?'Sender-only edit and recall rules remain in force. Group size exceptions are managed separately.':'Sender-only rules remain in force. Group-specific exceptions are not available yet.'),'note'));
 const group=make('section',null,'policy-block');group.append(make('h3',tr('Maximum group size')),make('p',tr('Group size includes the owner. Existing groups are preserved when a limit is reduced.'),'note'));
 const field=(parent,name,label,type,value,min,max)=>{const l=make('label',tr(label)),i=make('input');i.name=name;i.type=type;i.value=value??'';i.setAttribute('aria-label',tr(label));if(min!==undefined)i.min=min;if(max!==undefined)i.max=max;i.disabled=!result.available;l.append(i);parent.append(l);return i};
 const limit=field(group,'group_limit','Maximum group size','number',p.group_limit,2,100);limit.required=true;group.append(make('p',tr('Policy applies to group creation and new member additions.'),'note'));box.append(group);
 const message=make('section',null,'policy-block');
 for(const [action,label,timeLabel] of [['edit','Allow message editing','Edit time limit (seconds)'],['recall','Allow message recall','Recall time limit (seconds)']]){
  const l=make('label',null,'policy-checkbox'),c=make('input');c.type='checkbox';c.name=action+'_allowed';c.checked=p[action+'_allowed'];c.disabled=!result.available;l.append(c,make('span',tr(label)));message.append(l);field(message,action+'_seconds',timeLabel,'number',p[action+'_seconds'],1,31536000)
 }
 message.append(make('p',tr('Blank means no time limit.'),'note'),make('p',tr('Policy applies to new edit and recall requests.'),'note'));box.append(message);
 const footer=make('div',null,'policy-footer'),save=make('button',tr('Save policy'),'primary');save.type='submit';save.disabled=!result.available;footer.append(make('span',tr('Policy revision')+': '+p.revision),save);box.append(footer);if(!result.available)box.append(make('p',tr('Current policy requires the v19 database migration before editing.'),'note'));form.append(box);content.append(form);
 form.onsubmit=async e=>{e.preventDefault();if(save.disabled||!confirm(tr('Confirm messenger policy change?')))return;save.disabled=true;showError('error','');const f=form.elements;const secs=k=>f[k].value===''?null:Number(f[k].value);try{await api('/api/admin/messenger-policy',{revision:p.revision,group_limit:Number(f.group_limit.value),edit_allowed:f.edit_allowed.checked,edit_seconds:secs('edit_seconds'),recall_allowed:f.recall_allowed.checked,recall_seconds:secs('recall_seconds')});notice=tr('Changes saved.');await openPage('messenger')}catch(err){showError('error',err)}finally{save.disabled=!result.available}}
}

function roleEditor(c,r=null){
 const v=r||{id:null,revision:0,name:'',parent_id:null,permissions:['directory.read'],scope_roots:[],member_ids:[]};
 const parents=c.roles.filter(p=>c.parents.includes(p.id)&&p.valid&&p.permissions.includes('delegate')).map(p=>[p.id,p.name]);
 const editor=fields([{name:'name',label:'Role name',value:v.name,max:80},
 ...(!r?[{name:'parent_id',label:'Parent role',options:[...(c.super_admin?[['',tr('Root role')]]:[]),...parents],value:v.parent_id||parents[0]?.[0]||''}]:[]),
 {name:'permissions',label:'Permission actions',options:c.permissions.map(p=>[p,tr(p)]),multiple:true,value:v.permissions,required:true},
 {name:'scope_roots',label:'Department scope',options:c.departments.map(d=>[d.id,d.name]),multiple:true,value:v.scope_roots,required:true},
 {name:'member_ids',label:'Role members',options:c.people.map(p=>[p.id,p.name+' · '+p.id]),multiple:true,value:v.member_ids}],
 async f=>{if(!confirm(tr('Review and save this policy?')))throw Error(tr('Cancel'));return api('/api/admin/custom-roles',{action:r?'update':'create',id:v.id,revision:v.revision,name:f.name,parent_id:r?v.parent_id:f.parent_id||null,permissions:f.permissions,scope_roots:f.scope_roots,member_ids:f.member_ids})},r?'Edit role':'New role');
 const parentSelect=editor.querySelector('[name=parent_id]'),permissionSelect=editor.querySelector('[name=permissions]'),
  scopeSelect=editor.querySelector('[name=scope_roots]'),memberSelect=editor.querySelector('[name=member_ids]');
 const people=new Map(c.people.map(p=>[p.id,p]));
 const expand=roots=>{
  const ids=new Set(roots);
  for(let i=0;i<c.departments.length;i++){
   const size=ids.size;
   for(const d of c.departments)if(ids.has(d.parent_id))ids.add(d.id);
   if(ids.size===size)break
  }
  return ids
 };
 const limit=(select,allow)=>{
  for(const option of select.options){
   option.disabled=!allow(option.value);
   if(option.disabled&&option.selected)option.selected=false
  }
 };
 const limitMembers=()=>{
  const scope=expand([...scopeSelect.options].filter(o=>o.selected&&!o.disabled).map(o=>o.value));
  limit(memberSelect,id=>scope.has(people.get(id)?.department_id))
 };
 const limitParent=()=>{
  const parentId=r?v.parent_id:parentSelect.value;
  const parent=c.roles.find(p=>p.id===parentId&&p.valid&&p.permissions.includes('delegate'));
  const unrestricted=!parentId&&c.super_admin;
  const scope=expand(parent?.scope_roots??[]);
  limit(permissionSelect,p=>unrestricted||parent?.permissions.includes(p));
  limit(scopeSelect,id=>unrestricted||scope.has(id));
  limitMembers()
 };
 if(parentSelect)parentSelect.onchange=limitParent;
 scopeSelect.onchange=limitMembers;
 limitParent()
}
function renderRoles(content,c){
 content.append(make('p',tr('Custom roles grant only explicitly scoped administrative actions. Built-in roles are protected.'),'note'),btn('New role',()=>roleEditor(c),'primary'));
 const search=make('input');search.type='search';search.placeholder=tr('Search name or account ID');search.setAttribute('aria-label',tr('Search roles'));const result=make('div'),details=make('section',null,'admin-section role-details');details.hidden=true;content.append(search,details,result);
 const dep=id=>c.departments.find(x=>x.id===id)?.name||id;
 const person=id=>c.people.find(x=>x.id===id)?.name||id;
 const detail=r=>{
  details.replaceChildren(make('h2',r.name+' · '+tr('Role details')),btn('Close',()=>{details.hidden=true;details.replaceChildren();search.focus()}),
   table(['Field','Value'],[['Role name',r.name],['Account ID',r.id],['Parent role',c.roles.find(p=>p.id===r.parent_id)?.name||tr('Root role')],['Account status',tr(r.valid?'Role valid':'Role invalid')]]),
   make('h3',tr('Permission actions')),table(['Permission actions'],r.permissions.map(x=>[tr(x)])),
   make('h3',tr('Department scope')),table(['Department'],r.scope_roots.map(x=>[dep(x)])),
   make('h3',tr('Role members')),table(['Employee','Account ID'],r.member_ids.map(x=>[person(x),x])));
  details.hidden=false;details.scrollIntoView({block:'nearest'});details.tabIndex=-1;details.focus({preventScroll:true})
 };
 const render=()=>{const q=foldFeatureSearch(search.value.trim()),rows=c.roles.filter(r=>[r.id,r.name,...r.member_ids,...r.member_ids.map(person)].some(x=>foldFeatureSearch(String(x)).includes(q)));
  details.hidden=true;details.replaceChildren();result.replaceChildren();if(!rows.length){result.append(make('p',tr('No matching roles'),'note'));return}
  result.append(table(['Role name','Parent role','Permission actions','Department scope','Role members','Account status','Actions'],rows.map(r=>[
 r.name,c.roles.find(p=>p.id===r.parent_id)?.name||tr('Root role'),r.permissions.map(tr).join(' / '),r.scope_roots.map(dep).join(', '),r.member_ids.map(person).join(', ')||'—',tr(r.valid?'Role valid':'Role invalid'),actions(btn('View role details',()=>detail(r)),r.manageable?btn('Edit role',()=>roleEditor(c,r)):null,r.manageable&&!r.member_ids.length&&!c.roles.some(x=>x.parent_id===r.id)?btn('Delete empty role',()=>change('/api/admin/custom-roles',{action:'delete',id:r.id,revision:r.revision},tr('Delete {name}?',{name:r.name}))):null)
 ])))};search.oninput=render;render()
}
function renderScopedDirectory(content,c){
 const panel=make('section',null,'admin-section');content.append(panel,table(['Employee','Account ID','Department','Job title','Actions'],c.people.map(p=>[p.name,p.id,c.departments.find(d=>d.id===p.department_id)?.name||tr('Unassigned'),p.job_title||'—',actions(btn('Review permissions',async()=>{try{const r=await api('/api/admin/permission-check?user_id='+encodeURIComponent(p.id));panel.replaceChildren(make('h2',p.name+' · '+tr('Review permissions')),table(['Permission actions','Account status'],r.permissions.map(x=>[tr(x.permission),tr(x.allowed?'Allowed':'Denied')]))) }catch(e){showError('error',e)}}),p.can_edit?btn('Edit job title',()=>fields([{name:'job_title',label:'Job title',value:p.job_title,max:100,required:false}],v=>api('/api/admin/scoped-job',{id:p.id,expected_job_title:p.job_title,job_title:v.job_title}),'Edit job title')):null)])))
}
function renderGovernance(content,r){
 if(!r.available){content.append(make('p',tr('Governance migration required'),'note'));return}
 const p=r.policy,form=make('form',null,'policy-form'),box=make('section',null,'policy-section');
 const groups=[
 ['Self-service profile editing',[['edit_name','Allow display name changes'],['edit_bio','Allow bio changes'],['edit_avatar','Allow avatar changes']]],
 ['Directory presentation',[['show_bio','Show bio to other employees'],['show_job_title','Show job title to other employees'],['show_avatar','Show avatar to other employees']]],
 ['Message and meeting policy',[['moderator_recall','Allow room moderator recall'],['meeting_recording','Allow new meeting recordings']]],
 ['Attachment security',[['attachments_allowed','Allow new attachments'],['attachment_download','Allow attachment access']]]
 ];
 for(const [heading,items] of groups){
  const section=make('section',null,'policy-block');section.append(make('h3',tr(heading)));
  for(const [key,label] of items){const l=make('label',null,'policy-checkbox'),i=make('input');i.type='checkbox';i.name=key;i.checked=p[key];l.append(i,make('span',tr(label)));section.append(l)}
  if(heading==='Message and meeting policy')section.append(make('p',tr('All admitted participants must still consent. Existing recordings retain their original access rules.'),'note'));
  box.append(section)
 }
 const limits=make('section',null,'policy-block');
 for(const [key,label,min,max] of [['max_attachment_bytes','Maximum attachment bytes',1,5242880],['storage_limit_bytes','Attachment storage limit (bytes)',1,10995116277760],['retention_days','Retention preview days',1,3650],['session_seconds','Maximum session age (seconds)',300,86400]]){
  const l=make('label',tr(label)),i=make('input');i.type='number';i.name=key;i.min=min;i.max=max;i.value=p[key]??'';i.required=['max_attachment_bytes','session_seconds'].includes(key);l.append(i);limits.append(l)
 }
 const l=make('label',tr('Blocked extensions (comma-separated)')),i=make('input');i.name='blocked_extensions';i.value=p.blocked_extensions.join(', ');l.append(i);limits.append(l,make('p',tr('No content is deleted automatically.'),'note'));box.append(limits);
 const save=make('button',tr('Save governance policy'),'primary');save.type='submit';box.append(save);form.append(box);content.append(form);
 form.onsubmit=async e=>{e.preventDefault();if(save.disabled||!confirm(tr('Review and save this policy?')))return;save.disabled=true;
  const data={revision:p.revision};for(const k of Object.keys(p)){if(k==='revision')continue;const control=form.elements[k];data[k]=typeof p[k]==='boolean'?control.checked:k==='blocked_extensions'?control.value.split(',').map(x=>x.trim()).filter(Boolean):control.value===''?null:Number(control.value)}
  try{await api('/api/admin/governance',data);notice=tr('Changes saved.');await openPage('governance')}catch(e){showError('error',e)}finally{save.disabled=false}
 }
}
function editRoomRule(r=null){
 const v=r||{revision:0,room_id:'',edit_allowed:true,recall_allowed:true,moderator_recall:false,edit_seconds:null,recall_seconds:null};
 fields([...(!r?[{name:'room_id',label:'Group room ID',max:80}]:[]),...['edit_allowed','recall_allowed','moderator_recall'].map((k,n)=>({name:k,label:['Allow message editing','Allow message recall','Allow room moderator recall'][n],options:enumOptions([['true','Allowed'],['false','Denied']]),value:String(v[k])})),...['edit_seconds','recall_seconds'].map((k,n)=>({name:k,label:['Edit time limit (seconds)','Recall time limit (seconds)'][n],type:'number',min:1,maxValue:31536000,required:false,value:v[k]??''}))],
 f=>api('/api/admin/room-message-rules',{room_id:r?v.room_id:f.room_id,revision:v.revision,edit_allowed:f.edit_allowed==='true',recall_allowed:f.recall_allowed==='true',moderator_recall:f.moderator_recall==='true',edit_seconds:f.edit_seconds===''?null:Number(f.edit_seconds),recall_seconds:f.recall_seconds===''?null:Number(f.recall_seconds)}),r?'Edit room rule':'New room rule')
}
function renderRoomRules(content,r){
 content.append(make('p',tr('Room rules may restrict but never override an organization-wide deny. Moderator recall must be enabled at both levels.'),'note'));
 if(!r.available){content.append(make('p',tr('Governance migration required'),'note'));return}
 content.append(btn('New room rule',()=>editRoomRule(),'primary'),table(['Group room ID','Allow message editing','Allow message recall','Allow room moderator recall','Actions'],r.rules.map(r=>[r.room_id,tr(r.edit_allowed?'Allowed':'Denied')+(r.edit_seconds?' · '+r.edit_seconds+' s':''),tr(r.recall_allowed?'Allowed':'Denied')+(r.recall_seconds?' · '+r.recall_seconds+' s':''),tr(r.moderator_recall?'Allowed':'Denied'),btn('Edit room rule',()=>editRoomRule(r))])))
}
const meetingState=s=>tr(({scheduled:'Scheduled',ringing:'Ringing',active:'Active',ended:'Ended',cancelled:'Cancelled',declined:'Declined',missed:'Missed',off:'Off',consent:'Consent',starting:'Starting',recording:'Recording',stopping:'Stopping',processing:'Processing',ready:'Ready',failed:'Failed'})[s]||s);
function renderMeetingAdmin(content,r){
 content.append(make('p',tr('Meeting metadata only. Conversation content, participants and recording downloads remain separately protected.'),'note'));
 if(!r.available){content.append(make('p',tr('Governance migration required'),'note'));return}
 const date=v=>v?new Date(v).toLocaleString(adminLocale()):'—';
 content.append(table(['Meeting ID','Meeting type','Account status','Time','Participants','Recording status'],r.meetings.map(m=>[m.id,m.kind+' · '+m.mode,meetingState(m.state),date(m.starts_at||m.created_at),m.participants,meetingState(m.recording_state)])),make('h2',tr('Recording inventory')),table(['Recording ID','Meeting ID','Recording status','Recording bytes','Time'],r.recordings.map(x=>[x.id,x.meeting_id,meetingState(x.state),x.bytes??'—',date(x.created_at)])))
}
function renderResources(content,r,retention){
 const grid=make('div',null,'metrics');
 for(const [key,label] of [['accounts','Accounts'],['rooms','Chats'],['messages','Messages'],['attachment_count','Attachment count'],['attachment_bytes','Attachment bytes'],['recording_bytes','Recording bytes'],['audit_events','Audit events']]){const m=make('div',null,'metric');m.append(make('span',tr(label)),make('strong',Number(r[key]||0).toLocaleString(adminLocale())));grid.append(m)}
 content.append(grid,make('p',tr('Local message attachment storage only. Meeting recording storage is counted separately.'),'note'),make('p',tr('Accounting consistency')+': '+(r.accounting_consistent===null?'—':tr(r.accounting_consistent?'Verified':'Mismatch'))),make('h2',tr('Retention preview')),make('p',tr('No content is deleted automatically.'),'note'));
 if(retention.days===null)content.append(make('p',tr('Retention not configured')));else content.append(table(['Retention preview days','Cutoff','Older messages','Attachment bytes'],[[retention.days,retention.cutoff,retention.messages,retention.attachment_bytes]]));
 content.append(make('h2',tr('Daily activity (30 days)')),table(['Day','Messages','Active senders'],r.daily.map(x=>[x.day,x.messages,x.active_senders])))
}

function projectAdminPath(suffix=''){return has('projects_admin')?'/api/admin/projects'+suffix:'/api/admin/tasks/'+(suffix?suffix.slice(1):'projects')}
function renderRegistrationRequests(content){
 const box=make('section',null,'admin-section'),body=make('div'),foot=make('div',null,'row-actions');box.append(make('h2',tr('Project registration requests')),body,foot);content.append(box);const epoch=pageEpoch;let request=0;
 async function load(offset=0){
  const seq=++request;body.textContent=tr('Loading settings…');foot.replaceChildren();
  try{const data=await api('/api/admin/projects/registration-requests?offset='+offset);if(page!=='taskprojects'||epoch!==pageEpoch||seq!==request)return;
   body.replaceChildren();if(!data.requests.length)body.append(make('p',tr('No project registration requests'),'note'));
   else body.append(table(['Requested at','Requested by','Project code','Project name','Request reason','Review result','Review note','Actions'],data.requests.map(r=>[
    new Date(r.created_at).toLocaleString(adminLocale()),r.requester_name,r.code,r.name,r.reason,tr(r.status==='pending'?'Pending review':r.status==='approved'?'Approved':'Rejected'),r.review_note??'—',r.status==='pending'?actions(...[['approved','Approve project request'],['rejected','Reject project request']].map(([decision,label])=>btn(label,()=>fields([{name:'note',label:'Review note',max:500}],v=>api('/api/admin/projects/registration-requests',{id:r.id,decision,note:v.note}),label)))):'—'
   ])));
   if(offset>0)foot.append(btn('Previous requests',()=>void load(Math.max(0,offset-50))));if(data.next_offset!==null)foot.append(btn('Next requests',()=>void load(data.next_offset)));
  }catch{if(page==='taskprojects'&&epoch===pageEpoch&&seq===request)body.textContent=tr('Project registration request unavailable')}
 }
 void load();
}
async function createProjectWizard(people){
 const epoch=pageEpoch;let options=null;if(projectIntakeEnabled){try{options=await api("/api/admin/projects/intake?locale="+encodeURIComponent(uiLanguage()));if(page!=="taskprojects"||epoch!==pageEpoch||$("edit").open)return}catch{notice=tr("Project intake unavailable");$("feedback").textContent=notice;$("feedback").hidden=false;return}}
 const d=$('edit'),form=$('edit-form'),body=$('edit-fields'),submit=form.querySelector('button[type=submit]'),cancel=$('edit-cancel');
 let step=1,method='manual',busy=false,draft={code:'',name:'',members:[],project_type:'',color:'',start_date:'',billable:'',client_id:'',contact_id:'',preferred_template:''},requestKey=crypto.randomUUID(),lastPayload=null;
 const labelSubmit=key=>{submit.dataset.i18n=key;submit.textContent=tr(key)};
 const choice=(value,title,description)=>{const l=make('label',null,'mono-intake-option'),i=make('input');i.type='radio';i.name='creation_method';i.value=value;i.checked=method===value;i.onchange=()=>{if(i.checked)method=value};const text=make('span');text.append(make('strong',tr(title)),make('small',tr(description)));l.append(i,text);return l};
 function capture(){const fd=new FormData(form);draft={...draft,code:String(fd.get('code')??''),name:String(fd.get('name')??''),members:fd.getAll('members')};if(options)for(const k of ['project_type','color','start_date','billable','client_id','contact_id','preferred_template'])draft[k]=String(fd.get(k)??'')}
 function draw(){
  body.replaceChildren();$('edit-title').textContent=tr('Create project');showError('edit-error','');body.append(make('p',tr(step===1?'Step 1 of 2':'Step 2 of 2'),'mono-intake-step'));
  if(step===1){body.append(make('p',tr('Choose how to create the project')),choice('template','Use a template',options?'Select a template during registration.':'Select a template after registration.'),choice('manual','Manually create project','Create the project and configure phases manually.'),...(options?[choice('contract_review','Review a contract','Create the project, then review its contract with finance permission.')]:[make('p',tr(projectManagementEnabled?'Contract import is available after registration and an explicit finance grant.':'Contract-based generation is not available yet.'),'note')]));labelSubmit('Next');return}
  for(const [name,title,max] of [['name','Project name',150],['code','Project code',80]]){const l=make('label',tr(title)),i=make('input');i.name=name;i.maxLength=max;i.required=true;i.value=draft[name];i.setAttribute('aria-label',tr(title));l.append(i);body.append(l)}
  if(options){
   function field(name,title,control){const l=make('label',tr(title));control.name=name;control.setAttribute('aria-label',tr(title));l.append(control);body.append(l);return control}
   function choose(name,title,rows,required=false){const x=make('select');for(const [v,label] of rows)x.append(new Option(label,v));x.value=draft[name]??'';if(x.selectedIndex<0)x.selectedIndex=0;x.required=required;return field(name,title,x)}
   const unset=['',tr('Unspecified')];
   choose('color','Project color',[unset,['#2563EB',tr('Blue')],['#16A34A',tr('Green')],['#7C3AED',tr('Purple')],['#EA580C',tr('Orange')],['#64748B',tr('Gray')]]);
   const type=make('input');type.maxLength=100;type.value=draft.project_type;field('project_type','Project category',type);
   const date=make('input');date.type='date';date.min='1900-01-01';date.max='9999-12-31';date.value=draft.start_date;field('start_date','Start date',date);
   choose('billable','Billable',[unset,['true',tr('Billable')],['false',tr('Non-billable')]]);
   const client=choose('client_id','Client',[unset,...options.clients.map(x=>[x.id,x.code+' / '+x.name])]),contact=choose('contact_id','Client contact',[unset]);
   function drawContacts(){const previous=contact.value||draft.contact_id;contact.replaceChildren(new Option(tr('Unspecified'),''),...options.contacts.filter(x=>x.party_id===client.value).map(x=>new Option(x.name,x.id)));if([...contact.options].some(x=>x.value===previous))contact.value=previous;else contact.value='';contact.disabled=!client.value}
   client.onchange=drawContacts;drawContacts();
   if(method==='template')choose('preferred_template','Project template',[unset,...options.templates.map(t=>[t.key,t.name])],true);
  }
  const l=make('label',tr('Project members')),members=make('select');members.name='members';members.multiple=true;members.size=Math.min(7,Math.max(3,people.length));members.setAttribute('aria-label',tr('Project members'));for(const x of people.filter(x=>x.enabled)){const o=new Option(x.name,x.id);o.selected=draft.members.includes(x.id);members.append(o)}l.append(members);body.append(l,make('p',tr(options?'Fees and contract import require a separate project finance grant after registration.':'Only supported registration fields are shown. Client, category, start date and fee intake require further development.'),'note'),btn('Back',()=>{capture();step=1;draw()}));labelSubmit('Create')
 }
 function cancelGuard(e){if(busy)e.preventDefault()}
 d.addEventListener('cancel',cancelGuard);d.addEventListener('close',()=>{d.removeEventListener('cancel',cancelGuard);submit.disabled=cancel.disabled=false;labelSubmit('Save')},{once:true});
 form.onsubmit=async e=>{e.preventDefault();if(busy)return;if(step===1){step=2;draw();return}capture();busy=true;submit.disabled=cancel.disabled=true;
  try{let payload={code:draft.code,name:draft.name,members:draft.members};if(options){payload={...payload,creation_method:method,preferred_template:method==='template'?draft.preferred_template:null,project_type:draft.project_type.trim()||null,color:draft.color||null,start_date:draft.start_date||null,billable:draft.billable===''?null:draft.billable==='true',client_id:draft.client_id||null,contact_id:draft.contact_id||null};const encoded=JSON.stringify(payload);if(lastPayload!==encoded){requestKey=crypto.randomUUID();lastPayload=encoded}payload.operation_id=requestKey}const r=await api(options?'/api/admin/projects/intake':projectAdminPath(),payload);if(!/^[a-f0-9-]{36}$/i.test(r.project_id??''))throw Error('Request failed');const next=r.project_id,kind=method;d.close();notice=tr('Project created.');await openPage('taskprojects');if(page==='taskprojects'){const link=make('a',tr('Open created project'));link.href='/?dice_project='+encodeURIComponent(next)+'&project_start='+encodeURIComponent(kind);$('feedback').append(document.createTextNode(' '),link);$('feedback').hidden=false}}
  catch(e){showError('edit-error',e)}finally{busy=false;submit.disabled=cancel.disabled=false}
 };
 draw();d.showModal()
}
function renderManagementAccess(content,data){
 const section=make('section',null,'admin-section'),body=make('div'),epoch=pageEpoch,url='/api/admin/projects/management-access';
 section.append(make('h2',tr('Management access')),make('p',tr('Explicit grant only. Administrators cannot grant themselves access. Workforce grants expose aggregates, not other project identities.'),'note'),body);content.append(section);
 const accounts=data.accounts.filter(x=>x.enabled),others=accounts.filter(x=>x.id!==identity.id);
 const request=(kind,project,grantee,subject,expected,capability,reason)=>api(url,{kind,project_id:project,grantee_id:grantee,subject_id:subject,expected,capability,reason,operation_id:crypto.randomUUID()});
 const capOptions=[['reader',tr('Finance reader')],['drafter',tr('Finance drafter')]];
 async function load(){
  try{const grants=await api(url);if(page!=='taskprojects'||epoch!==pageEpoch)return;body.replaceChildren();
   body.append(make('h3',tr('Finance access')));
   const projectOptions=data.projects.filter(p=>!p.archived_at&&p.members.some(m=>others.some(a=>a.id===m.user_id)));
   for(const p of projectOptions){const eligible=p.members.filter(m=>others.some(a=>a.id===m.user_id)),existing=grants.finance.filter(r=>r.project_id===p.id);
    const row=make('div',null,'row-actions');row.append(make('strong',p.code+' / '+p.name),btn('Grant finance access',()=>fields([{name:'user',label:'Grantee',options:eligible.map(m=>[m.user_id,m.name]),value:eligible[0].user_id},{name:'cap',label:'Finance access',options:capOptions,value:'reader'},{name:'reason',label:'Reason',max:500}],v=>{const prior=existing.find(x=>x.user_id===v.user)?.capability??'none';return request('finance',p.id,v.user,null,prior,v.cap,v.reason)},'Grant finance access')));body.append(row)}
   if(grants.finance.length)body.append(table(['Project code','Grantee','Finance access','Actions'],grants.finance.map(g=>[g.code,g.name,tr(g.capability==='reader'?'Finance reader':'Finance drafter'),g.user_id!==identity.id?btn('Revoke access',()=>fields([{name:'reason',label:'Reason',max:500}],v=>request('finance',g.project_id,g.user_id,null,g.capability,'none',v.reason),'Revoke access')):'-'])));else body.append(make('p',tr('No grants'),'note'));
   body.append(make('h3',tr('Workforce access')));
   if(others.length&&accounts.length>1)body.append(btn('Grant workforce access',()=>fields([{name:'planner',label:'Planner',options:others.map(a=>[a.id,a.name]),value:others[0].id},{name:'subject',label:'Person whose aggregate is visible',options:accounts.map(a=>[a.id,a.name]),value:accounts.find(x=>x.id!==others[0].id)?.id},{name:'reason',label:'Reason',max:500}],v=>request('workforce',null,v.planner,v.subject,'none','granted',v.reason),'Grant workforce access'),'primary'));
   if(grants.workforce.length)body.append(table(['Planner','Person whose aggregate is visible','Actions'],grants.workforce.map(g=>[g.planner_name,g.person_name,g.planner_id!==identity.id?btn('Revoke access',()=>fields([{name:'reason',label:'Reason',max:500}],v=>request('workforce',null,g.planner_id,g.person_id,'granted','none',v.reason),'Revoke access')):'-'])));else body.append(make('p',tr('No grants'),'note'));
   body.append(make('h3',tr('Delegation history')),table(['Date','Type','Grantee','Reason','Actions'],grants.events.map(e=>[new Date(e.recorded_at).toLocaleString(adminLocale()),e.kind,e.grantee_id,e.reason,e.previous_capability+' -> '+e.next_capability])));
  }catch(e){if(page==='taskprojects'&&epoch===pageEpoch)body.textContent=tr('Request failed')}
 }
 void load()
}
function renderTaskProjectsAdmin(content,data){
 const people=data.accounts,global=data.scope!=='project';
 content.append(make('p',tr('Private task content is not available to administrators.'),'note'));
 if(!global)content.append(make('p',tr('Project managers may manage categories only.'),'note'));
 if(global)content.append(btn('Create project',()=>registrationEnabled?createProjectWizard(people):fields([{name:'code',label:'Project code',max:80},{name:'name',label:'Project name',max:150},{name:'members',label:'Project members',options:people.filter(x=>x.enabled).map(x=>[x.id,x.name+' / '+x.id]),multiple:true,value:[]}],v=>api(projectAdminPath(),v),'Create project'),'primary'));
 content.append(table(['Project code','Project name','Project lifecycle','Project members','Actions'],data.projects.map(p=>{
  const list=make('div');for(const m of p.members){
   const row=make('div',null,'row-actions');row.append(make('span',m.name+' / '+m.user_id+' / '+tr(m.role==='manager'?'Project manager':'Project member')));
   if(global&&!p.archived_at&&people.some(x=>x.id===m.user_id&&x.enabled))row.append(btn('Change project role',()=>fields([{name:'role',label:'Project role',options:[['member',tr('Project member')],['manager',tr('Project manager')]],value:m.role},{name:'reason',label:'Reason',max:500}],v=>api(projectAdminPath('/membership-role'),{project_id:p.id,user_id:m.user_id,role:v.role,reason:v.reason,expected_revision:p.revision}),'Change project role')));
   if(global&&m.user_id!==identity.id&&!p.archived_at)row.append(btn('Remove project member',async()=>{if(!confirm(tr('Remove {name} from this project?',{name:m.name})))return;try{await api(projectAdminPath('/membership'),{project_id:p.id,user_id:m.user_id,enabled:false,expected_revision:p.revision});notice=tr('Changes saved.');await openPage('taskprojects')}catch(e){showError('error',e)}}));list.append(row)
  }
  const eligible=people.filter(x=>x.enabled&&!p.members.some(m=>m.user_id===x.id));
  return [p.code,p.name,tr(p.archived_at?'Archived project':'Active project'),list,actions(global?btn('Edit task project',()=>fields([{name:'name',label:'Project name',value:p.name,max:200},{name:'state',label:'Project lifecycle',value:p.archived_at?'archived':'active',options:[['active',tr('Active project')],['archived',tr('Archived project')]]},{name:'reason',label:'Project state change reason',max:500,required:false}],v=>api(projectAdminPath(),{id:p.id,name:v.name,archived:v.state==='archived',expected_revision:p.revision,reason:v.reason}),'Edit task project')):null,global&&!p.archived_at&&eligible.length?btn('Add project member',()=>fields([{name:'user_id',label:'Employee',options:eligible.map(x=>[x.id,x.name+' / '+x.id]),value:eligible[0].id}],v=>api(projectAdminPath('/membership'),{project_id:p.id,user_id:v.user_id,enabled:true,expected_revision:p.revision}),'Add project member')):null)]
 })));
 if(global&&registrationEnabled&&has('projects_admin'))renderRegistrationRequests(content);
 if(global&&projectManagementEnabled&&auth?.role==='super_admin')renderManagementAccess(content,data);
 if(Array.isArray(data.categories)){
  const projects=data.projects.filter(p=>!p.archived_at),opts=[...(global?[['',tr('General category')]]:[]),...projects.map(p=>[p.id,p.code+' / '+p.name])];
  content.append(make('h2',tr('Task categories')));
  if(opts.length)content.append(btn('Create category',()=>fields([{name:'name',label:'Category name',max:150},{name:'project_id',label:'Project name',options:opts,value:opts[0][0]}],v=>api('/api/admin/tasks/categories',{name:v.name,project_id:v.project_id||null}),'Create category'),'primary'));
  content.append(table(['Category name','Project name','Category state','Actions'],data.categories.map(c=>{
   const project=data.projects.find(p=>p.id===c.project_id),choices=[['yes',tr('Enabled for new tasks')],['no',tr('Disabled for new tasks')]];
   return [c.name,project?project.name:tr('General category'),tr(c.enabled?'Enabled for new tasks':'Disabled for new tasks'),actions(btn('Edit category',()=>fields([{name:'name',label:'Category name',max:150,value:c.name},{name:'enabled',label:'Category state',options:c.id==='00000000-0000-4000-8000-000000000001'?[choices[0]]:choices,value:c.enabled?'yes':'no'}],v=>api('/api/admin/tasks/categories',{id:c.id,name:v.name,enabled:v.enabled==='yes',expected_revision:c.revision}),'Edit category')))]
  })));
 }
}
// Numeric-only translation cost details stay inside the existing system permission.
function translationCount(value){
 try{return BigInt(value??0).toLocaleString(adminLocale())}catch{return '—'}
}
function translationDollars(value){
 try{
  const nano=BigInt(value??0),whole=nano/1000000000n,part=(nano%1000000000n).toString().padStart(9,'0').replace(/0+$/,'').padEnd(2,'0');
  return '$'+whole.toLocaleString('en-US')+'.'+part
 }catch{return '—'}
}
function renderTranslationOverview(content,translation){
 const box=make('section',null,'admin-section');box.id='translation-overview';
 const usage=translation.cost_usage,provider=translation.enabled?(translation.provider==='openai'?tr('OpenAI API'):tr('Local model — no external API')):tr('Disabled');
 box.append(make('h2',tr('Translation service')),make('p',provider+(translation.provider==='openai'&&usage?.rates?.model?' · '+usage.rates.model:''),'note'));
 const metric=(label,value,id)=>{const m=make('div',null,'metric');if(id)m.id=id;m.append(make('span',tr(label)),make('strong',String(value)));return m};
 const session=make('div',null,'metrics');
 for(const [key,label] of [['requests','Requests'],['cache_hits','Cache hits'],['failures','Failures'],['source_characters','Source characters']])session.append(metric(label,translationCount(translation[key])));
 box.append(make('p',tr('Current server session only'),'note'),session);
 const section=make('section',null,'translation-cost');section.id='translation-cost-usage';section.setAttribute('aria-labelledby','translation-cost-heading');
 const title=make('div',null,'translation-cost-title'),h=make('h2',tr('Translation API usage and cost'));h.id='translation-cost-heading';title.append(h,btn('Refresh usage',()=>void openPage('system')));section.append(title);
 if(!usage?.available||!usage.tracked_since){section.append(make('p',tr('Cost tracking is not available. No past costs can be inferred from the translation cache.'),'note'));box.append(section);content.append(box);return}
 const started=new Date(usage.tracked_since).toLocaleString(adminLocale(),{timeZone:'Asia/Ho_Chi_Minh',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false});
 section.append(make('p',tr('Cost tracking started: {time}',{time:started+' (UTC+7)'}),'note'));
 if(!usage.tracking_active)section.append(make('p',tr('Cost tracking is inactive. Historical records are shown if available.'),'note'));
 const value=r=>BigInt(r?.started??0)>0n&&BigInt(r?.priced??0)===0n?tr('No priced usage'):translationDollars(r?.estimated_nano_usd);
 const daily=usage.daily??{},monthly=usage.monthly??{},metrics=make('div',null,'metrics translation-cost-metrics');
 metrics.append(metric('Today — estimated cost',value(daily),'translation-cost-today'),metric('This month — estimated cost',value(monthly),'translation-cost-month'),metric('Recorded calls today / this month',translationCount(daily.started)+' / '+translationCount(monthly.started),'translation-cost-calls'),metric('Unpriced calls',translationCount(monthly.unpriced_calls),'translation-cost-unpriced'));
 section.append(metrics);
 const tokenMetrics=make('div',null,'metrics translation-cost-metrics');
 tokenMetrics.append(metric('Input tokens',translationCount(monthly.input_tokens),'translation-cost-input'),metric('Cached input tokens',translationCount(monthly.cached_input_tokens),'translation-cost-cached'),metric('Output tokens',translationCount(monthly.output_tokens),'translation-cost-output'),metric('API errors',translationCount(monthly.api_failures),'translation-cost-failed'));
 section.append(tokenMetrics);
 if(BigInt(monthly.unpriced_calls??0)>0n)section.append(make('p',tr('Each period may be incomplete: {count} calls have no price or confirmed usage.',{count:translationCount(monthly.unpriced_calls)}),'note'));
 if(usage.tracking_errors||usage.unrecorded_attempts)section.append(make('p',tr('Usage recording errors: {errors}; unrecorded attempts: {attempts}.',{errors:translationCount(usage.tracking_errors),attempts:translationCount(usage.unrecorded_attempts)}),'note'));
 const rates=usage.rates;
 if(rates)section.append(make('p',tr('Standard rates per 1M tokens (USD): input {input}, cached input {cached}, output {output}.',{input:rates.input_per_million_usd,cached:rates.cached_input_per_million_usd,output:rates.output_per_million_usd}),'note'));
 section.append(make('p',tr('Recorded usage only. Standard short-context estimates, not the OpenAI invoice. Earlier usage, missing receipts, extra premiums, discounts and taxes are not included.'),'note'));
 section.append(make('h3',tr('Daily API usage — last 31 days')));
 if(!usage.days?.length)section.append(make('p',tr('No recorded usage yet.'),'note'));
 else{
  const dailyTable=table(['Date (Vietnam time)','Provider calls','Unpriced calls','Input tokens','Cached input tokens','Output tokens','API errors','Estimated cost (USD)'],usage.days.map(r=>[r.day,translationCount(r.started),translationCount(r.unpriced_calls),translationCount(r.input_tokens),translationCount(r.cached_input_tokens),translationCount(r.output_tokens),translationCount(r.api_failures),value(r)]));
  dailyTable.id='translation-cost-daily';const wrap=make('div',null,'translation-cost-table');wrap.append(dailyTable);section.append(wrap)
 }
 box.append(section);content.append(box)
}
async function openPage(next){
 if(!next||!has(required[next]))return;window.disposeDiceFeedbackAdmin?.();if(next!=='invitations')oneTimeInvitation=null;closeDetails();activateMode(next);page=next;const epoch=++pageEpoch;$('page-title').textContent=tr(titles[page]);showError('error','');$('feedback').textContent=notice;$('feedback').hidden=!notice;notice='';const content=$('content');content.replaceChildren();content.setAttribute('aria-busy','true');
 const loading=make('p',tr('Loading settings…'),'admin-loading');loading.setAttribute('role','status');content.append(loading);
 for(const b of navButtons()){const current=navPage(b)===page;b.classList.toggle('active',current);if(current)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')}
 // Existing renderers append into content; clear the placeholder on the first
 // render. Navigation epoch still protects late data and stale errors.
 const ready=()=>{if(epoch===pageEpoch){loading.remove();content.removeAttribute('aria-busy')}};
 try{
  if(next==='feedback'){
   const cap=await window.diceFeedbackBoot?.({getToken:()=>token,getActor:()=>identity?.id,info:{enabled:true},getLanguage:uiLanguage,widget:false,getModule:()=> 'admin'});
   if(epoch!==pageEpoch||page!==next)return;
   if(!cap?.is_triage)throw Error('Setting unavailable or permission changed.');
   ready();window.mountDiceFeedbackAdmin(content,{cap,alive:()=>epoch===pageEpoch&&page===next&&!!token});return
  }
  if(next==='system'){const stats=await api('/api/admin/system');if(page!==next||epoch!==pageEpoch)return;const grid=make('div',null,'metrics');for(const [k,l] of [['accounts','Accounts'],['active_sessions','Active sessions'],['rooms','Chats'],['messages','Messages'],['schema','Schema']]){const m=make('div',null,'metric');m.append(make('span',tr(l)),make('strong',stats[k]??'—'));grid.append(m)}content.append(grid,make('p',tr('Organization administration · {mode} environment.',{mode:tr(mode)}),'note'));renderTranslationOverview(content,stats.translation||{});return}
  if(['roles','scoped','governance','roomrules','meetings','resources'].includes(next)){
   if(next==='resources'){const [r,p]=await Promise.all([api('/api/admin/resources'),api('/api/admin/retention-preview')]);if(page===next&&epoch===pageEpoch)renderResources(content,r,p);return}
   const endpoints={roles:'custom-roles',scoped:'scoped-directory',governance:'governance',roomrules:'room-message-rules',meetings:'meeting-inventory'},renderers={roles:renderRoles,scoped:renderScopedDirectory,governance:renderGovernance,roomrules:renderRoomRules,meetings:renderMeetingAdmin};
   const r=await api('/api/admin/'+endpoints[next]);if(page===next&&epoch===pageEpoch)renderers[next](content,r);return
  }
  if(next==='taskprojects'){const r=await api(projectAdminPath());if(page===next&&epoch===pageEpoch)renderTaskProjectsAdmin(content,r);return}
  if(next==='messenger'){const r=await api('/api/admin/messenger-policy');if(page!==next||epoch!==pageEpoch)return;renderMessengerPolicy(content,r);return}
  if(next==='invitations'){const [r,d]=await Promise.all([api('/api/admin/invitations'),api('/api/admin/departments')]);if(page!==next||epoch!==pageEpoch)return;departments=d.departments;renderInvitations(content,r);return}
  if(['orggroups','orgunits','orgfields'].includes(next)){
   const [r,d,e]=await Promise.all([api('/api/admin/org-catalog'),api('/api/admin/departments'),api('/api/admin/employees')]);if(page!==next||epoch!==pageEpoch)return;departments=d.departments;orgPeople=e.employees;orgCatalogPage(content,r,next);return
  }
  if(next==='capacity'){const r=await api('/api/admin/room-capacity');if(page!==next||epoch!==pageEpoch)return;renderRoomCapacity(content,r);return}
  if(next==='employees'){
   const [e,d]=await Promise.all([api('/api/admin/employees'),api('/api/admin/departments')]);if(page!==next||epoch!==pageEpoch)return;departments=d.departments;
   employeeManager(content,e);return
  }
  if(next==='departments'){
   const [d,e]=await Promise.all([api('/api/admin/departments'),api('/api/admin/employees')]);if(page!==next||epoch!==pageEpoch)return;departments=d.departments;
   content.append(departmentTree(),make('p',tr('Create hierarchical departments and assign employee profiles.'),'note'),btn('Create department',()=>fields([{name:'name',label:'Department name',max:80},{name:'parent_id',label:'Parent department',options:[['',tr('Root')],...depOptions().slice(1)]}],v=>api('/api/admin/departments',{action:'create',name:v.name,parent_id:v.parent_id||null}),'Create department')),table(['Department','Parent','Actions'],departments.map(d=>[d.name,departments.find(p=>p.id===d.parent_id)?.name||tr('Root'),actions(btn('Details',()=>openDepartmentDetail(d,e.employees,departments)),btn('Rename',()=>fields([{name:'name',label:'Name',value:d.name,max:80}],v=>api('/api/admin/departments',{action:'rename',id:d.id,name:v.name}),'Rename department')),btn('Move',()=>fields([{name:'parent_id',label:'New parent',options:[['',tr('Root')],...depOptions().slice(1).filter(([id])=>id!==d.id)],value:d.parent_id||''}],v=>api('/api/admin/departments',{action:'move',id:d.id,parent_id:v.parent_id||null}),'Move department')), btn('Delete empty department',()=>change('/api/admin/departments',{action:'delete',id:d.id},tr('Delete {name}?',{name:d.name}))))])));return
  }
  if(next==='sessions'){const d=await api('/api/admin/sessions');if(page!==next||epoch!==pageEpoch)return;content.append(table(['Employee','Account','Active sessions','Latest expiry','Actions'],d.sessions.map(s=>[s.name,s.id,s.active_sessions,s.latest_expiry?new Date(s.latest_expiry).toLocaleString(adminLocale()):'—',sessionActions(s)])));return}
  if(next==='audit'){const d=await api('/api/admin/audit');if(page!==next||epoch!==pageEpoch)return;content.append(table(['Time','Actor','Action','Target','Details'],d.logs.map(l=>[new Date(l.created_at).toLocaleString(adminLocale()),l.actor_id,auditAction(l.action),l.target_id,make('span',JSON.stringify(l.details))])));return}
 }catch(e){if(page===next&&epoch===pageEpoch)showError('error',e.status===403?'Setting unavailable or permission changed.':e)}
 finally{ready()}
}
$('minh').onclick=()=>login('minh');$('jiwon').onclick=()=>login('jiwon');$('pilot').onsubmit=e=>{e.preventDefault();login($('username').value,$('password').value)};
$('signout').onclick=async()=>{clearSavedAdminSession();try{await api('/api/auth/logout',{})}catch{}finally{token='';identity=null;auth=null;location.reload()}};$('refresh').onclick=()=>openPage(page);$('edit-cancel').onclick=()=>$('edit').close();
$('session-close').onclick=()=>$('session-detail').close();
$('session-detail').onclose=async()=>{
 const account=$('session-detail').dataset.account;
 if(page!=='sessions')return;
 await openPage('sessions');
 if(page!=='sessions')return;
 const target=[...$('content').querySelectorAll('button[data-account]')].find(b=>b.dataset.account===account)||$('refresh');
 target.focus();
};
for(const b of $('nav').querySelectorAll('[data-page],[data-product-page],[data-org-page]'))b.onclick=()=>openPage(b.dataset.page||b.dataset.productPage||b.dataset.orgPage);
$('admin-language').onchange=()=>changeLanguage($('admin-language').value,true);
window.addEventListener('storage',e=>{if(e.key===languageKey||e.key===null)changeLanguage(readAdminLanguage())});
window.addEventListener('languagechange',()=>{if(adminLanguage==='system')changeLanguage('system')});
for(const d of document.querySelectorAll('dialog'))d.addEventListener('close',flushLanguage);
applyAdminLabels();
api('/api/info').then(info=>{mode=info.mode;attendanceFixtureEnabled=mode==='fixture'&&info.workplace_attendance===true;registrationEnabled=info.project_execution===true;projectManagementEnabled=info.project_execution_capabilities?.management===true;projectIntakeEnabled=info.project_execution_capabilities?.intake===true;$('fixture').hidden=mode!=='fixture';$('pilot').hidden=mode!=='pilot';applyAdminLabels();return restoreAdminSession()}).catch(e=>showError('login-error',e)).finally(finishAdminStartup)
