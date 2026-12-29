#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Curated additions for high-value Japanese-life vocabulary missing from OpenJLPT.
Fields: word|reading|romaji|level|pos|en|zh|exam|life|scenes|ex_ja|ex_zh|collocations|notes
UTF-8; ';' separates list items inside a field."""
import json, os, re
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TXT = r'''
コンビニ|こんびに|konbini|N4|n|convenience store|便利店|中|高|shopping,daily|駅の前に新しいコンビニができました。|车站前新开了一家便利店。|コンビニで買う;コンビニに寄る|—
レシート|れしーと|reshiito|N4|n|receipt|小票；收据|低|高|shopping|レシートを捨てないでください。|请不要扔掉小票。|レシートをもらう;レシートを確認する|—
領収書|りょうしゅうしょ|ryoushuusho|N3|n|official receipt|收据；发票|中|高|shopping,work,admin|会社に出すので領収書をください。|因为要交给公司，请给我开收据。|領収書を発行する;領収書をもらう|—
電話番号|でんわばんごう|denwabangou|N4|n|phone number|电话号码|中|高|contact,admin|予約のとき電話番号を聞かれました。|预约时被问到电话号码。|電話番号を教える;電話番号を入力する|—
メールアドレス|めーるあどれす|meeruadoresu|N4|n|email address|电子邮箱地址|中|高|contact|メールアドレスを間違えないでください。|请不要写错邮箱地址。|メールアドレスを登録する;メールアドレスを変更する|—
パスワード|ぱすわーど|pasuwaado|N4|n|password|密码|低|高|contact|パスワードは他の人に教えないでください。|请不要把密码告诉别人。|パスワードを設定する;パスワードを忘れる|—
キャンセル|きゃんせる|kyanseru|N3|n,vs|cancellation|取消|中|高|travel,work,shopping|予約をキャンセルしたいのですが。|我想取消预约。|予約をキャンセルする;キャンセル料|—
支払い|しはらい|shiharai|N3|n|payment|支付；付款|中|高|shopping,admin,work|支払いはカードでもいいですか。|可以用信用卡支付吗？|支払いをする;支払い方法|动词是「支払う」。
クレジットカード|くれじっとかーど|kurejittokaado|N4|n|credit card|信用卡|低|高|shopping,admin|この店ではクレジットカードが使えますか。|这家店可以用信用卡吗？|クレジットカードで払う;クレジットカードを使う|—
電子マネー|でんしまねー|denshi manee|N3|n|electronic money|电子货币|低|高|shopping|電子マネーで支払うとポイントが付きます。|用电子货币支付会获得积分。|電子マネーで払う;電子マネーをチャージする|—
保険証|ほけんしょう|hokenshou|N3|n|insurance card|保险证|中|高|health,admin|受付で保険証を見せてください。|请在接待处出示保险证。|保険証を見せる;保険証を提示する|—
処方箋|しょほうせん|shohousen|N2|n|prescription|处方|中|高|health|医者に処方箋を書いてもらいました。|医生给我开了处方。|処方箋を出す;処方箋をもらう|—
腹痛|ふくつう|fukutsuu|N3|n|abdominal pain|腹痛；肚子疼|低|高|health|昨日から腹痛が続いています。|从昨天开始肚子一直疼。|腹痛がある;腹痛を訴える|—
住民票|じゅうみんひょう|juuminhyou|N2|n|certificate of residence|住民票|中|高|admin,housing|引っ越しの手続きで住民票が必要です。|搬家办手续需要住民票。|住民票を取る;住民票の写し|—
敷金|しききん|shikikin|N2|n|security deposit|押金|中|高|housing|部屋を借りるときは敷金がかかります。|租房时需要押金。|敷金を払う;敷金がかかる|—
礼金|れいきん|reikin|N2|n|key money|礼金（租房时付给房东的酬金）|低|高|housing|この物件は礼金がありません。|这处房源不收礼金。|礼金を払う;礼金なし|—
引っ越し|ひっこし|hikkoshi|N3|n|moving|搬家|中|高|housing,daily|来月、新しいアパートに引っ越しします。|下个月搬到新公寓。|引っ越しをする;引っ越しの準備|—
分別|ぶんべつ|bunbetsu|N2|n|sorting; classification|分类；辨别|中|高|housing|ゴミは地域のルールに従って分別してください。|请按照当地规则分类垃圾。|ゴミを分別する;分別収集|—
警報|けいほう|keihou|N2|n|warning; alarm|警报|中|中|time|台風の警報が出ています。|发布了台风警报。|警報が出る;警報を出す|—
注意報|ちゅういほう|chuihou|N2|n|advisory; warning|注意报；预警|低|中|time|大雨注意報が出ました。|发布了大雨预警。|注意報が出る;大雨注意報|—
残業|ざんぎょう|zangyou|N3|n,vs|overtime work|加班|中|高|work|今日は残業で帰りが遅くなります。|今天要加班，回家会很晚。|残業する;残業代|—
取引先|とりひきさき|torihikisaki|N3|n|business partner; client|客户；交易对象|中|高|work|取引先にメールを送りました。|给客户发了邮件。|取引先と取引する;取引先を訪問する|—
お会計|おかいけい|okaikei|N4|n|bill; check|结账；账单|低|高|food,shopping|すみません、お会計をお願いします。|不好意思，请结账。|お会計をお願いする;お会計はこちら|—
おすすめ|おすすめ|osusume|N4|n|recommendation|推荐|低|高|food,shopping|この店のおすすめは何ですか。|这家店的推荐是什么？|おすすめを聞く;おすすめの料理|—
惣菜|そうざい|souzai|N3|n|side dish; prepared food|熟食；配菜|低|高|food,shopping|スーパーで惣菜を買って帰りました。|在超市买了熟食回家。|惣菜を買う;お惣菜|—
レジ袋|れじぶくろ|rejibukuro|N4|n|plastic shopping bag|购物袋|低|高|shopping|レジ袋は有料です。|购物袋是收费的。|レジ袋をもらう;レジ袋を断る|—
宅配|たくはい|takuhai|N3|n|home delivery|送货上门|低|高|shopping,contact|宅配で注文した本が届きました。|网购的书送到了。|宅配で届く;宅配サービス|—
配送|はいそう|haisou|N3|n|delivery|配送|低|高|shopping|配送には三日かかります。|配送需要三天。|配送料;配送を頼む|—
発送|はっそう|hassou|N3|n,vs|shipping; dispatch|发货|低|高|shopping,admin|ご注文の商品は明日発送します。|您订购的商品将于明天发货。|発送する;発送準備|—
振込|ふりこみ|furikomi|N3|n|bank transfer|转账|中|高|admin|家賃は毎月銀行で振込します。|房租每月通过银行转账。|振込で払う;振込手数料|—
引き落とし|ひきおとし|hikiotoshi|N2|n|automatic debit|自动扣款|中|高|admin|電気代は口座から引き落としになります。|电费会从账户自动扣款。|口座から引き落とされる;引き落とし日|—
口座|こうざ|kouza|N3|n|bank account|账户|中|高|admin|給料は銀行の口座に振り込まれます。|工资会汇入银行账户。|口座を開く;口座番号|—
暗証番号|あんしょうばんごう|anshoubangou|N3|n|PIN|密码（银行卡等）|中|高|admin|カードの暗証番号を入力してください。|请输入卡的密码。|暗証番号を入力する;暗証番号を忘れる|—
ATM|えーてぃーえむ|eetiiemu|N4|n|ATM|自动取款机|低|高|admin|駅の近くにATMがありますか。|车站附近有ATM吗？|ATMでお金を下ろす;ATMを使う|—
手数料|てすうりょう|tesuuryou|N2|n|fee; commission|手续费|中|高|admin|振込には手数料がかかります。|转账需要手续费。|手数料がかかる;手数料を払う|—
受取人|うけとりにん|uketorinin|N3|n|recipient|收件人；收款人|低|高|admin,contact|振込先の受取人を確認してください。|请确认转账的收款人。|受取人を確認する;受取人名|—
請求書|せいきゅうしょ|seikyuusho|N2|n|invoice; bill|账单；发票|中|高|work,admin|今月分の請求書が届きました。|收到了本月的账单。|請求書を送る;請求書を発行する|—
見積もり|みつもり|mitsumori|N2|n|estimate; quotation|报价；估价|中|高|work|修理の見積もりをお願いしました。|请人给了维修报价。|見積もりを取る;見積もりを出す|—
納期|のうき|nouki|N2|n|delivery date|交货期|低|中|work|商品の納期を確認してください。|请确认商品的交货期。|納期を確認する;納期に間に合う|—
有給|ゆうきゅう|yuukyuu|N3|n|paid leave|带薪休假|低|高|work|来週、有給を取る予定です。|下周打算请带薪假。|有給を取る;有給休暇|—
履歴書|りれきしょ|rirekisho|N3|n|resume|履历书；简历|中|高|work|面接の前に履歴書を書きました。|面试前写了简历。|履歴書を書く;履歴書を提出する|—
求人|きゅうじん|kyuujin|N2|n|job offer; recruitment|招聘|低|中|work|駅前の店がアルバイトを求めています。|车站前的店在招兼职。|求人を探す;求人広告|—
手当|てあて|teate|N2|n|allowance; benefit|补贴|低|中|work|通勤手当は別に支給されます。|交通补贴另行发放。|通勤手当;家族手当|—
退社|たいしゃ|taisha|N3|n,vs|leaving work; retirement|下班；离职|低|中|work|今日は六時に退社します。|今天六点下班。|定時に退社する;退社時間|—
在宅|ざいたく|zaitaku|N3|n|working from home; at home|在家（办公）|低|高|work|明日は在宅で仕事をします。|明天在家办公。|在宅勤務;在宅ワーク|—
テレワーク|てれわーく|tere waaku|N3|n|telework|远程办公|低|高|work|週に二日はテレワークです。|每周有两天远程办公。|テレワークをする;テレワーク制度|—
喫煙|きつえん|kitsuen|N2|n,vs|smoking|吸烟|低|中|daily|ここは喫煙できません。|这里不能吸烟。|喫煙所;喫煙禁止|—
非常口|ひじょうぐち|hijouguchi|N3|n|emergency exit|紧急出口|低|中|transport,daily|非常口の場所を確認しておきましょう。|先确认一下紧急出口的位置吧。|非常口を確認する;非常口の表示|—
駐輪場|ちゅうりんじょう|chuurinjou|N3|n|bicycle parking|自行车停车场|低|高|transport|駅の駐輪場はいつも満車です。|车站的自行车停车场总是满的。|駐輪場を利用する;駐輪場に停める|—
満車|まんしゃ|mansha|N3|n|full (parking)|满车；车位已满|低|中|transport|駐車場は満車でした。|停车场已经满了。|満車で入れない;満車の表示|—
空車|くうしゃ|kuusha|N3|n|vacant (parking/taxi)|空车；有空位|低|中|transport|タクシーの空車が出ました。|有空的出租车了。|空車を見つける;空車の表示|—
遅延|ちえん|chien|N2|n,vs|delay|延误；晚点|中|高|transport|事故のため電車に遅延が出ています。|因为事故，电车晚点了。|遅延する;遅延証明書|—
運休|うんきゅう|unkyuu|N2|n,vs|service suspension|停运|中|中|transport|台風でバスが運休しました。|因为台风，公交停运了。|運休する;運休になる|—
欠航|けっこう|kekkou|N2|n,vs|flight cancellation|航班取消|低|中|transport,travel|大雪で飛行機が欠航になりました。|因为大雪，航班取消了。|欠航する;欠航になる|—
乗り遅れる|のりおくれる|noriokureru|N3|v1|to miss (a train/bus)|没赶上（车、船）|中|高|transport|寝坊して電車に乗り遅れました。|起晚了，没赶上电车。|電車に乗り遅れる;バスに乗り遅れる|—
整理券|せいりけん|seiriken|N3|n|numbered ticket|整理券；排队号码|低|高|shopping,transport|入口で整理券を取ってください。|请在入口处取号。|整理券を取る;整理券の番号|—
呼び出し|よびだし|yobidashi|N3|n|call; summoning|叫号；呼叫|低|高|shopping,admin|受付で番号が呼ばれるまで待ってください。|请在接待处等到叫号。|呼び出しを待つ;呼び出しボタン|—
番号札|ばんごうふだ|bangoufuda|N3|n|number tag|号码牌|低|高|admin|受付で番号札をもらいました。|在接待处拿了号码牌。|番号札をもらう;番号札を渡す|—
試着|しちゃく|shichaku|N3|n,vs|trying on clothes|试穿|低|高|shopping|このシャツを試着してもいいですか。|这件衬衫可以试穿吗？|試着する;試着室|—
返品|へんぴん|henpin|N2|n,vs|return (goods)|退货|低|高|shopping|サイズが合わないので返品したいです。|尺寸不合适，想退货。|返品する;返品を断る|—
保証書|ほしょうしょ|hoshousho|N3|n|warranty|保修卡|低|高|shopping|保証書とレシートは大切に保管してください。|请妥善保管保修卡和小票。|保証書をもらう;保証書を保管する|—
品切れ|しなぎれ|shinagire|N3|n|out of stock|缺货；售罄|低|高|shopping|すみません、その商品は品切れです。|不好意思，那件商品缺货了。|品切れになる;品切れ中|—
税込|ぜいこみ|zeikomi|N3|n|tax included|含税|低|高|shopping|表示価格は税込です。|标价是含税的。|税込価格;税込で表示する|—
税抜|ぜいぬき|zeinuki|N3|n|tax excluded|不含税|低|中|shopping|この値段は税抜きですか。|这个价格是不含税的吗？|税抜価格;税抜き表示|—
チェックイン|ちぇっくいん|chekkuin|N4|n,vs|check-in|入住；办理登机手续|低|高|travel|ホテルのチェックインは三時からです。|酒店三点开始办理入住。|チェックインする;チェックイン時間|—
チェックアウト|ちぇっくあうと|chekkuauto|N4|n,vs|check-out|退房；办理登机手续|低|高|travel|チェックアウトは十一時までです。|退房时间是十一点之前。|チェックアウトする;チェックアウト時間|—
朝食付き|ちょうしょくつき|choushokutsuki|N3|n|with breakfast|含早餐|低|高|travel|この宿は朝食付きで一泊八千円です。|这家旅馆含早餐住一晚八千日元。|朝食付きの部屋;朝食付きプラン|—
案内所|あんないじょ|annaijo|N3|n|information desk|咨询处；问讯处|低|高|travel,transport|駅の案内所で地図をもらいました。|在车站问讯处拿到了地图。|案内所で聞く;観光案内所|—
迷う|まよう|mayou|N3|v5u|to get lost; to hesitate|迷路；犹豫|中|高|transport,daily|道に迷って、駅に戻れませんでした。|迷路了，回不了车站。|道に迷う;迷わないで|—
バイク|ばいく|baiku|N4|n|motorcycle|摩托车|低|高|transport|雨の日はバイクに乗りません。|下雨天不骑摩托车。|バイクに乗る;バイクを停める|—
切符売り場|きっぷうりば|kippuuriba|N3|n|ticket office|售票处|低|高|transport|切符売り場は改札の右側です。|售票处在检票口右侧。|切符売り場で買う;切符売り場を探す|—
改札口|かいさつぐち|kaisatsuguchi|N3|n|ticket gate|检票口|低|高|transport|改札口の前で待ち合わせましょう。|在检票口前碰面吧。|改札口を出る;改札口で待つ|—
ホームページ|ほーむぺーじ|hoomupeeji|N3|n|website; homepage|网站；主页|低|高|contact|詳しくは公式ホームページをご覧ください。|详情请看官方主页。|ホームページを見る;公式ホームページ|—
メール|めーる|meeru|N4|n|email|电子邮件|中|高|contact|後でメールを送ります。|稍后发邮件给您。|メールを送る;メールをもらう|—
添付|てんぷ|tenpu|N3|n,vs|attachment|附件；附上|低|高|contact,work|履歴書をメールに添付して送りました。|把简历作为附件发邮件了。|添付する;添付ファイル|—
送信|そうしん|soushin|N3|n,vs|sending|发送|低|高|contact|送信ボタンを押してください。|请按发送键。|送信する;送信ボタン|—
受信|じゅしん|jushin|N3|n,vs|receiving|接收|低|中|contact|メールを受信しました。|收到了邮件。|受信する;受信ボックス|—
返信|へんしん|henshin|N3|n,vs|reply|回复；回信|低|高|contact|メールの返信が来ました。|收到邮件回复了。|返信する;返信を待つ|—
転送|てんそう|tensou|N3|n,vs|forwarding|转发|低|中|contact|このメールを上司に転送してください。|请把这封邮件转发给上司。|メールを転送する;転送する|—
宛先|あてさき|atesaki|N3|n|recipient address|收件地址；收件人|低|高|contact|宛先を確認してから送ってください。|请确认收件地址后再发送。|宛先を確認する;宛先を間違える|—
件名|けんめい|kenmei|N3|n|subject (of email)|主题|低|高|contact|件名に用件を書いてください。|请在主题里写明来意。|件名を書く;件名を付ける|—
添付ファイル|てんぷふぁいる|tenpu fairu|N3|n|attached file|附件文件|低|高|contact,work|添付ファイルを開いて確認しました。|打开附件确认了。|添付ファイルを送る;添付ファイルを開く|—
充電|じゅうでん|juuden|N3|n,vs|charging|充电|低|高|contact|スマホの充電が切れそうです。|手机快要没电了。|充電する;充電が切れる|—
充電器|じゅうでんき|juudenki|N3|n|charger|充电器|低|高|contact|充電器を貸してもらえますか。|能借一下充电器吗？|充電器をつなぐ;充電器を忘れる|—
画面|がめん|gamen|N3|n|screen|屏幕；画面|低|高|contact|画面にエラーが出ています。|屏幕上显示错误。|画面を見る;画面に表示する|—
更新|こうしん|koushin|N3|n,vs|update; renewal|更新；续期|中|高|contact,admin,housing|アプリを最新の版に更新してください。|请把应用更新到最新版本。|更新する;更新ボタン|—
インストール|いんすとーる|insutooru|N3|n,vs|installation|安装（软件）|低|高|contact|このアプリをインストールしてもいいですか。|可以安装这个应用吗？|インストールする;インストール方法|—
アプリ|あぷり|apuri|N4|n|app|应用程序|低|高|contact|便利なアプリを教えてください。|请告诉我好用的应用。|アプリを使う;アプリをダウンロードする|—
ログイン|ろぐいん|roguin|N3|n,vs|login|登录|低|高|contact|まずアカウントにログインしてください。|请先登录账户。|ログインする;ログイン画面|—
ログアウト|ろぐあうと|roguauto|N3|n,vs|logout|退出登录|低|中|contact|使った後はログアウトしましょう。|使用后退出登录吧。|ログアウトする;ログアウト画面|—
アカウント|あかうんと|akaunto|N3|n|account|账户；账号|低|高|contact|アカウントのパスワードを忘れました。|忘了账户密码。|アカウントを作る;アカウントを削除する|—
着信|ちゃくしん|chakushin|N3|n,vs|incoming call|来电；收到|低|中|contact|会議中に電話の着信がありました。|开会时来了电话。|着信がある;着信履歴|—
折り返し|おりかえし|orikaeshi|N3|n|call back|回电|低|高|contact,work|お手数ですが、後で折り返しをお願いします。|麻烦您稍后回电。|折り返し電話する;折り返し連絡する|—
届け出|とどけで|todokede|N2|n|notification; filing|申报；登记|中|高|admin|引っ越しの届け出を市役所に出しました。|向市役所提交了搬家的申报。|届け出をする;届け出を出す|—
受理|じゅり|juri|N2|n,vs|acceptance (of application)|受理|低|中|admin|申請は無事に受理されました。|申请顺利被受理了。|受理する;受理される|—
押印|おういん|ouin|N2|n,vs|affixing a seal|盖章|低|中|admin|この欄に押印してください。|请在这一栏盖章。|押印する;押印欄|—
本人確認|ほんにんかくにん|honninkakunin|N2|n|identity verification|身份确认|中|高|admin,contact|契約のときに本人確認が必要です。|签约时需要确认身份。|本人確認をする;本人確認書類|—
証明書|しょうめいしょ|shoumeisho|N2|n|certificate|证明书|中|高|admin|在学証明書を発行してもらいました。|开具了在学证明。|証明書を発行する;証明書をもらう|—
免許証|めんきょしょう|menkyoshou|N3|n|license|驾照；执照|中|高|admin,transport|運転するときは免許証が必要です。|开车时需要驾照。|免許証を見せる;免許証を提示する|—
在留カード|ざいりゅうかーど|zairyuukaado|N3|n|residence card|在留卡|低|高|admin|外国人は在留カードを持ち歩く必要があります。|外国人需要随身携带在留卡。|在留カードを見せる;在留カードを更新する|—
国民健康保険|こくみんけんこうほけん|kokuminkenkouhoken|N3|n|national health insurance|国民健康保险|低|高|health,admin|会社を辞めたら国民健康保険に入ります。|辞职后要加入国民健康保险。|国民健康保険に加入する;国民健康保険料|—
年金|ねんきん|nenkin|N2|n|pension|年金；养老金|中|高|admin,work|将来の年金について考えておきましょう。|提前考虑一下将来的养老金吧。|年金を払う;年金をもらう|—
市役所|しやくしょ|shiyakusho|N3|n|city hall|市政府|中|高|admin|市役所で住民票を取ります。|在市役所办理住民票。|市役所に行く;市役所の窓口|—
区役所|くやくしょ|kuyakusho|N3|n|ward office|区政府|低|高|admin|区役所は駅から歩いて五分です。|区政府离车站步行五分钟。|区役所で手続きする;区役所の窓口|—
町役場|まちやくば|machiyakuba|N3|n|town hall|町公所|低|中|admin|田舎では町役場で手続きをします。|在乡下要到町公所办手续。|町役場に行く;町役場の窓口|—
自治体|じちたい|jichitai|N2|n|local government|地方自治体|低|中|admin|自治体によってゴミのルールが違います。|不同自治体的垃圾规则不一样。|自治体のルール;自治体に問い合わせる|—
町内会|ちょうないかい|chounaikai|N2|n|neighborhood association|町内会；社区自治会|低|高|housing,admin|町内会の掃除に参加しました。|参加了町内会的清扫。|町内会に加入する;町内会の役員|—
回覧板|かいらんばん|kairanban|N2|n|circular notice|传阅板（社区通知）|低|中|housing|回覧板で地域のお知らせが回ってきます。|社区通知通过传阅板传过来。|回覧板を回す;回覧板を見る|—
粗大ゴミ|そだいごみ|sodaigomi|N3|n|bulky waste|大件垃圾|中|高|housing|粗大ゴミを出すときは予約が必要です。|扔大件垃圾需要预约。|粗大ゴミを出す;粗大ゴミの収集日|—
可燃ゴミ|かねんごみ|kanengomi|N3|n|burnable trash|可燃垃圾|低|高|housing|可燃ゴミは月曜日と木曜日に出します。|可燃垃圾在周一和周四扔。|可燃ゴミを出す;可燃ゴミの日|—
不燃ゴミ|ふねんごみ|funengomi|N3|n|non-burnable trash|不可燃垃圾|低|中|housing|不燃ゴミは決められた袋に入れます。|不可燃垃圾要放进指定的袋子。|不燃ゴミを出す;不燃ゴミの日|—
資源ゴミ|しげんごみ|shigengomi|N3|n|recyclable trash|资源垃圾|低|中|housing|資源ゴミは地域ごとに分別します。|资源垃圾按地区分类。|資源ゴミを出す;資源ゴミの回収|—
ゴミ袋|ごみぶくろ|gomibukuro|N3|n|trash bag|垃圾袋|低|高|housing,shopping|市の指定のゴミ袋を買ってください。|请购买市里指定的垃圾袋。|ゴミ袋に入れる;指定ゴミ袋|—
分別収集|ぶんべつしゅうしゅう|bunbetsushuushuu|N2|n|segregated collection|分类收集|低|中|housing|この町では来月から分別収集が始まります。|这个町下个月开始分类收集。|分別収集に協力する;分別収集を始める|—
歯ブラシ|はぶらし|haburashi|N4|n|toothbrush|牙刷|低|高|health,daily|旅行用に新しい歯ブラシを買いました。|为旅行买了新牙刷。|歯ブラシを換える;歯ブラシを使う|—
シャンプー|しゃんぷー|shanpuu|N3|n|shampoo|洗发水|低|高|daily,shopping|シャンプーが切れたので買ってきます。|洗发水用完了，我去买。|シャンプーを使う;シャンプーを買う|—
体調|たいちょう|taichou|N3|n|physical condition|身体状况|中|高|health|最近、体調がいいです。|最近身体状况很好。|体調がいい;体調を崩す|—
鼻水|はなみず|hanamizu|N3|n|runny nose|鼻涕|低|高|health|風邪で鼻水が止まりません。|因为感冒，鼻涕流个不停。|鼻水が出る;鼻水が止まらない|—
アレルギー|あれるぎー|arerugii|N3|n|allergy|过敏|中|高|health|卵アレルギーがあります。|我对鸡蛋过敏。|アレルギーがある;アレルギー反応|—
花粉症|かふんしょう|kafunshou|N3|n|hay fever|花粉症|中|高|health|春になると花粉症がひどくなります。|一到春天花粉症就严重。|花粉症がひどい;花粉症の薬|—
予防接種|よぼうせっしゅ|yobousesshu|N2|n|vaccination|预防接种|低|高|health|子供の予防接種に行きました。|带孩子去进行了预防接种。|予防接種を受ける;予防接種の予約|—
診療時間|しんりょうじかん|shinryoujikan|N2|n|consultation hours|门诊时间|低|高|health|この病院の診療時間は九時から六時までです。|这家医院的门诊时间是九点到六点。|診療時間を確認する;診療時間外|—
処方|しょほう|shohou|N2|n,vs|prescription|处方；开药|低|中|health|病院で薬を処方してもらいました。|医院给我开了药。|薬を処方する;処方箋|—
服用|ふくよう|fukuyou|N2|n,vs|taking medicine|服用|低|中|health|薬は食後に服用してください。|请在饭后服药。|服用する;服用方法|—
副作用|ふくさよう|fukusayou|N2|n|side effect|副作用|中|高|health|この薬の副作用について説明を受けました。|听了关于这种药副作用的说明。|副作用が出る;副作用を説明する|—
救急車|きゅうきゅうしゃ|kyuukyuusha|N3|n|ambulance|救护车|中|高|health|事故で救急車を呼びました。|因为事故叫了救护车。|救急車を呼ぶ;救急車で運ばれる|—
救急|きゅうきゅう|kyuukyuu|N3|n|emergency; first aid|急救；急诊|低|高|health|救急のときは119番に電話してください。|急救时请拨打119。|救急外来;救急車|—
休日|きゅうじつ|kyuujitsu|N3|n|holiday; day off|休息日；节假日|中|高|time,health|休日は病院が閉まっています。|节假日医院不营业。|休日に出かける;休日診療|—
薬剤師|やくざいし|yakuzaishi|N2|n|pharmacist|药剂师|低|高|health|薬局で薬剤師に相談しました。|在药局咨询了药剂师。|薬剤師に相談する;薬剤師の資格|—
看護師|かんごし|kangoshi|N3|n|nurse|护士|中|高|health,work|看護師が血圧を測ってくれました。|护士给我量了血压。|看護師になる;看護師に相談する|—
皮膚科|ひふか|hifuka|N2|n|dermatology|皮肤科|低|高|health|湿疹が治らないので皮膚科に行きます。|湿疹不好，所以去皮肤科。|皮膚科を受診する;皮膚科の医者|—
'''

def main():
    entries = []
    for line in TXT.strip().splitlines():
        line = line.strip()
        if not line or line.startswith('#'):
            continue
        p = [x.strip() for x in line.split('|')]
        if len(p) < 13:
            print('BAD LINE', len(p), line[:80]); continue
        word, reading, romaji, level, pos, en, zh, exam, life, scenes, ex_ja, ex_zh, colloc = p[:13]
        notes = p[13] if len(p) > 13 and p[13] != '—' else ''
        entries.append({
            'word': word, 'reading': reading, 'romaji': romaji, 'level': level,
            'pos': pos.split(','), 'meanings': [x.strip() for x in en.split(';') if x.strip()],
            'zh': [x.strip() for x in zh.split('；') if x.strip()],
            'exam': exam, 'life': life,
            'scenes': [x.strip() for x in scenes.split(',') if x.strip()],
            'examples': [{'ja': ex_ja, 'furigana': None, 'zh': ex_zh, 'zh_src': '人工编写', 'en': None}],
            'collocations': [x.strip() for x in colloc.split(';') if x.strip()],
            'synonyms': [], 'notes': [notes] if notes else [],
            'level_note': '人工判定（非官方）',
        })
    out = os.path.join(ROOT, 'tools', 'manual_words.json')
    with open(out, 'w', encoding='utf-8') as f:
        json.dump(entries, f, ensure_ascii=False, indent=1)
    print('wrote', len(entries), 'entries ->', out)

if __name__ == '__main__':
    main()
