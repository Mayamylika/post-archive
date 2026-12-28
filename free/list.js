/* 免費送你：要加一樣新的，在最上面加一段（會自動掛「最新」），其他都不用動。
   no    固定編號，用過就不換、不重複（貼文會寫「找 3 號」，網址尾巴加 #3 會直接跳到那一格）
   grade 適合幾年級：1～9 的數字；不分年級寫 []；給大人的寫 ['大人']
   kind  種類：作文、數學、專注力……沒有的直接寫新的，上面的按鈕會自己多一顆
   img   縮圖 480×360 的 jpg，放 free/thumb/，檔名用編號，40KB 以內
   before 以前就來要過的人數，不知道就寫 0
   post  這一號在臉書的哪一篇貼文（網址），大家回那篇留言拿密碼；沒寫就先到「加入社群」頁
   ask   那篇貼文問大家的問題，像聊天，不要寫「留言幾號領取」
   href  按鈕打開哪裡；btn 按鈕上的字；zip 整包下載（沒有就不寫） */
window.FREE_LIST = [
  {no:5, before:0, post:'', ask:'你家孩子通分卡在哪裡？', name:'通分學習單', line:'先看少哪一塊，只補那一塊', grade:[5], gradeText:'五年級', kind:'數學', img:'thumb/5.jpg', href:'tongfen.html', btn:'打開學習單'},
  {no:4, before:0, post:'', ask:'你家孩子寫作文，最怕哪一步？', name:'作文，先玩一句', line:'一年級丟紙骰子，三年級寫開頭', grade:[1,3,4,5,6], gradeText:'一年級、三年級起', kind:'作文', img:'thumb/4.jpg', href:'zuowen.html', btn:'打開來玩', zip:'MAIya-story-dice-4.zip', zipText:'下載四張骰子'},
  {no:3, before:0, post:'', ask:'你家一年級的，最近說過什麼好笑的話？', name:'一年級免費玩 12 款', line:'作文小遊戲，有注音', grade:[1], gradeText:'一年級', kind:'作文', img:'thumb/3.jpg', href:'grade1/', btn:'打開來玩'},
  {no:2, before:0, post:'', ask:'孩子分心的時候，你最常說哪一句？', name:'陪練手冊精選 8 頁', line:'孩子分心、卡住，大人可以怎麼說', grade:['大人'], gradeText:'給大人', kind:'專注力', img:'thumb/2.jpg', href:'MAIya-parent-8.pdf', btn:'打開手冊'},
  {no:1, before:0, post:'', ask:'你家孩子做什麼事最坐得住？', name:'專注力闖關 56 關', line:'冬至＋聖誕，附答案', grade:[], gradeText:'不分年級', kind:'專注力', img:'thumb/1.jpg', href:'MAIya-focus-56.pdf', btn:'打開闖關'}
];
