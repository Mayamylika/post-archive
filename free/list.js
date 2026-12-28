/* 免費送你：要加一樣新的，有貼文的放最上面（第一個有貼文的自動掛「最新」），預告放在它後面，其他都不用動。
   no    固定編號，用過就不換、不重複（貼文會寫「找 3 號」，網址尾巴加 #3 會直接跳到那一格）
   grade 適合幾年級：1～9 的數字；不分年級寫 []；給大人的寫 ['大人']
   kind  種類：作文、數學、專注力……沒有的直接寫新的，上面的按鈕會自己多一顆
   img   縮圖 480×360 的 jpg，放 free/thumb/，檔名用編號，40KB 以內
   before 以前就來要過的人數，不知道就寫 0
   post  這一號在臉書的哪一篇貼文（網址），大家回那篇留言拿密碼；沒寫就掛「預告」、不放臉書按鈕
   ask   那篇貼文問大家的問題，像聊天，不要寫「留言幾號領取」
   tip   回他的時候先教的一個小方法（\n＝換行）
   btn   按鈕上的字，還沒做好的不寫（就沒有輸入密碼的地方，密碼表也不會有它）；zipText 第二顆下載鈕的字（沒有就不寫）
   open  不用密碼、直接打開的才寫：檔案路徑（相對 free/）。
   date  貼文那天（'2026-12-28'），有貼文就要寫：自動送七天，到期變「這次送完了」、按鈕消失（台灣時間）
   until 不照七天的才寫：送到哪一天（含那天）；untilText 日期想換個說法才寫
   其他的，檔案放在哪裡不寫在這裡，寫在鎖裡（公開的檔案不要出現檔案路徑） */
window.FREE_LIST = [
  {no:5, before:0, date:'2026-12-28', post:'https://www.facebook.com/100090996800482/posts/pfbid02tRYpHBmmwz6tPJASG1fqxHFDtM1eSpUwHJMCjeKEcCQXAm1uP373fKVfdC3Eaxxyl/', tip:'先不要急著再練通分\n看他是一塊有多大、等值分數，還是公倍數卡住\n卡哪一塊，就只補那一塊', ask:'你家孩子通分卡在哪裡？', name:'通分學習單', line:'先看少哪一塊，只補那一塊', grade:[5], gradeText:'五年級', kind:'數學', img:'thumb/5.jpg', btn:'打開學習單'},
  {no:6, before:0, post:'', ask:'', name:'三角形面積', line:'三角形為什麼要除以 2？歪來歪去，面積為什麼不會變？', grade:[5], gradeText:'五年級', kind:'數學', img:'thumb/6.jpg'},
  {no:4, before:0, post:'', tip:'先不要叫他寫\n用說的，說一句就好\n好笑也沒關係，說得出來再寫', ask:'你家孩子寫作文，最怕哪一步？', name:'作文，先玩一句', line:'一年級丟紙骰子，三年級寫開頭', grade:[1,3,4,5,6], gradeText:'一年級、三年級起', kind:'作文', img:'thumb/4.jpg', btn:'打開來玩', zipText:'下載四張骰子'},
  {no:3, before:0, post:'', tip:'先玩，說得出一句話就好\n一次玩一關，不用玩完', ask:'你家一年級的，最近說過什麼好笑的話？', name:'一年級免費玩 12 款', line:'作文小遊戲，有注音', grade:[1], gradeText:'一年級', kind:'作文', img:'thumb/3.jpg', btn:'打開來玩'},
  {no:2, before:0, post:'', tip:'孩子漏掉、選錯，不一定是不專心\n很多時候是看到差不多就停了\n先陪他練怎麼回來，不用急著唸他', ask:'孩子分心的時候，你最常說哪一句？', name:'陪練手冊精選 8 頁', line:'孩子分心、卡住，大人可以怎麼說', grade:['大人'], gradeText:'給大人', kind:'專注力', img:'thumb/2.jpg', btn:'打開手冊', open:'fad3290e9324a879/MAIya-parent-8.pdf', until:'2027-01-01', untilText:'送到元旦'},
  {no:1, before:0, post:'', tip:'一天一關，五到十分鐘就好\n開始前，請他用自己的話說一次要做什麼\n錯了先不要急著講答案', ask:'你家孩子做什麼事最坐得住？', name:'專注力闖關 56 關', line:'冬至＋聖誕，附答案', grade:[], gradeText:'不分年級', kind:'專注力', img:'thumb/1.jpg', btn:'打開闖關', open:'800d5c5303c099ba/MAIya-focus-56.pdf', until:'2027-01-01', untilText:'送到元旦'}
];
