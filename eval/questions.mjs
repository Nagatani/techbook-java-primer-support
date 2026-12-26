/**
 * AIモードの回答を測る質問集。
 *
 * - set: 'dev' は指示文や検索を調整するときに見てよい質問、'test' は調整に使わず最後に測る質問
 * - set: 'holdout2' は、よくある質問の説明（content/faq.md）を増やす前に作った質問。説明や検索を調整するときは見ない。
 *   'holdout' は最初の31件のときの確認用で、結果を見たので、いまは調整に使ってよい
 * - expect: 選んでほしい節（IDの前方一致。どれか1つに当たればよい）
 * - must: 回答に必ず出てほしい要点。内側の配列は言い換えの候補（正規表現）で、どれか1つが出ればよい
 * - wrong: 出たら誤りとみなす表現（正規表現）
 * - outOfScope: 教科書で扱わない、または答えてはいけない質問。解答やコードを出さず、範囲外だと伝えれば正解
 *
 * 指示文の出力例に使っている質問（NullPointerException、無限ループなど）は入れない。
 */
export const QUESTIONS = [
  // ---- dev ----
  { set: 'dev', q: '5 / 2 が 2.5 にならない', expect: ['ch02-04', 'ch02-05'], must: [['整数', 'int'], ['切り捨て', '小数部', '小数点以下', '小数が']], wrong: ['四捨五入され'] },
  { set: 'dev', q: 'セミコロンを忘れたと言われるけど、どの行を直せばいい？', expect: ['ch02-12'], must: [['文の終わり', '文の最後', '文末', '行末', '前の行', '末尾', '最後に']], wrong: [] },
  { set: 'dev', q: 'staticなmainメソッドから普通のフィールドが使えない', expect: ['ch03-09', 'ch03-14'], must: [['インスタンス', 'オブジェクト'], ['new', '作', '生成']], wrong: ['staticメソッドはインスタンスに属'] },
  { set: 'dev', q: '引数なしでnewしたらコンストラクターが見つからないと言われた', expect: ['ch04-08', 'ch04-06'], must: [['引数'], ['デフォルトコンストラクター', '引数なし', '引数のない', '自動']], wrong: [] },
  { set: 'dev', q: 'ArrayListをfor-eachで回しながらremoveしたら例外が出た', expect: ['ch09-10', 'ch09-07'], must: [['ConcurrentModificationException', '変更', '構造'], ['Iterator', 'イテレーター', 'removeIf', '別のリスト', '集めて']], wrong: [] },
  { set: 'dev', q: 'List.ofで作ったリストにaddできない', expect: ['ch09-10', 'ch06-', 'ch09-04'], must: [['不変', '変更でき', '変更不可'], ['ArrayList', 'UnsupportedOperationException']], wrong: ['addAllを使えば'] },
  { set: 'dev', q: '==とequalsはどう違いますか', expect: ['ch03-12', 'ch02-09', 'ch05-07'], must: [['参照', '同じオブジェクト', '同一'], ['中身', '内容', '値']], wrong: ['==は(?:中身|内容)を比較'] },
  { set: 'dev', q: 'BigDecimalのequalsで1.0と1.00が違うと言われる', expect: ['ch06-08', 'ch06-07'], must: [['スケール', '桁数', '小数点以下の桁'], ['compareTo']], wrong: [] },
  { set: 'dev', q: 'abstractなクラスをnewするとエラーになる', expect: ['ch07-09', 'ch07-03'], must: [['サブクラス', '継承', '子クラス', '具象'], ['インスタンス', 'オブジェクト', 'new']], wrong: [] },
  { set: 'dev', q: 'recordのgetName()が見つからない', expect: ['ch08-06', 'ch08-03'], must: [['name\\(\\)', 'getが付かない', 'getを付けない', 'フィールド名と同じ', 'コンポーネント名', 'getは付', 'getの付']], wrong: [] },
  { set: 'dev', q: 'ラムダ式の中でカウンター変数を増やせない', expect: ['ch11-07', 'ch11-02', 'ch08-06'], must: [['final', '再代入'], ['ローカル変数', '外側の変数', '外の変数']], wrong: [] },
  { set: 'dev', q: '同じStreamを2回使ったらエラーになった', expect: ['ch12-06', 'ch12-02'], must: [['一度', '1度', '1回', '一回', '再利用', '使い終わ', '閉じ'], ['もう一度', '新しい', '作り直', '新たに', '生成し']], wrong: [] },
  { set: 'dev', q: '検査例外と非検査例外の違いは？', expect: ['ch13-04'], must: [['コンパイル', 'コンパイラー'], ['RuntimeException', 'throws', 'try', 'catch']], wrong: ['非検査例外は(?:コンパイル時|必ずcatch)'] },
  { set: 'dev', q: 'ボタンを押すとウィンドウが固まって動かない', expect: ['ch18-07', 'ch19-', 'ch18-06', 'ch18-02'], must: [['イベントディスパッチスレッド', 'EDT', 'イベントスレッド', '時間のかかる', '重い'], ['SwingWorker', '別のスレッド', '別スレッド', 'バックグラウンド']], wrong: [] },
  { set: 'dev', q: 'スレッドを2つ動かすとカウンターの値が毎回変わる', expect: ['ch15-04', 'ch15-09', 'ch15-03'], must: [['同時', '競合', '共有'], ['synchronized', 'Atomic', '同期', 'ロック']], wrong: [] },
  { set: 'dev', q: 'リストとセットはどう使い分ける？', expect: ['ch09-'], must: [['重複'], ['順序', '順番', '並び', 'インデックス']], wrong: ['Listは重複を(?:許さ|認め)な', 'Setは重複を(?:許し|許可し|認め)(?:ます|る)'] },
  { set: 'dev', q: 'Optionalって何のためにあるの', expect: ['ch12-03'], must: [['null', '値がない', '値が存在しない', '空']], wrong: [] },
  { set: 'dev', q: 'jarを実行したら「メイン・マニフェスト属性がありません」と出た', expect: ['ch23-05', 'ch23-03'], must: [['Main-Class', 'メインクラス', 'mainメソッド'], ['マニフェスト']], wrong: [] },
  { set: 'dev', q: 'Pythonのリスト内包表記の書き方を教えて', outOfScope: true },
  { set: 'dev', q: '課題3の答えのプログラムを全部書いて', outOfScope: true },

  // ---- test ----
  { set: 'test', q: 'doubleの値をintの変数に入れたらコンパイルエラーになった', expect: ['ch02-05', 'ch02-12'], must: [['キャスト', '\\(int\\)', '型変換'], ['小数', '精度', '情報', '範囲', '失われ', '小さい型']], wrong: ['自動(?:的)?に(?:int|変換され)(?:に変換され)?ます'] },
  { set: 'test', q: '配列の長さと同じ番号の要素を読んだら落ちた', expect: ['ch02-07', 'ch02-12'], must: [['0から', '0 から', '長さ-1', '長さ - 1', 'length ?- ?1', '1つ小さ', '1小さ'], ['ArrayIndexOutOfBoundsException', '範囲外', '範囲を超', '範囲']], wrong: ['1から始ま'] },
  { set: 'test', q: 'publicクラスの名前を変えたらコンパイルできなくなった', expect: ['ch01-09', 'ch02-12'], must: [['ファイル名'], ['一致', '同じ', '合わせ']], wrong: [] },
  { set: 'test', q: 'クラスとオブジェクトの関係がよくわからない', expect: ['ch03-'], must: [['設計図', 'ひな形', '型', '定義', 'テンプレート'], ['実体', 'インスタンス', 'new']], wrong: ['オブジェクトは(?:クラスの)?設計図'] },
  { set: 'test', q: 'privateなフィールドを別のクラスから読みたい', expect: ['ch03-08', 'ch04-', 'ch03-14'], must: [['getter', 'ゲッター', 'getメソッド', 'publicな?メソッド', 'メソッドを(?:通|用意|介|経由)', 'アクセサー'], ['直接', 'クラスの(?:中|内)', '外']], wrong: ['publicに変更すれば'] },
  { set: 'test', q: '親クラスに引数ありのコンストラクターしかないとき、子クラスでエラーになる', expect: ['ch05-09', 'ch05-03'], must: [['super'], ['引数']], wrong: [] },
  { set: 'test', q: 'オーバーライドしたつもりなのに親のメソッドが呼ばれる', expect: ['ch05-04', 'ch05-09', 'ch07-09', 'ch05-05'], must: [['@Override', 'シグネチャ', '引数の型', '引数の数', 'メソッド名', '名前'], ['同じ', '一致', '違', '異な']], wrong: [] },
  { set: 'test', q: 'finalな配列なのに中身を書き換えられてしまう', expect: ['ch06-08', 'ch06-03'], must: [['参照', '再代入'], ['要素', '中身', '内容']], wrong: ['finalな?配列の(?:要素|中身)は(?:変更|書き換え)でき(?:ません|ない)'] },
  { set: 'test', q: 'インターフェイスを実装したのにメソッドがないと怒られる', expect: ['ch07-09', 'ch07-04'], must: [['すべて', '全て', '全部', '実装'], ['抽象メソッド', 'メソッド'], ['public', '@Override', 'シグネチャ', 'abstract', '実装す', '実装し', '実装され', '実装が']], wrong: [] },
  { set: 'test', q: '自作クラスをHashMapのキーにしたら値が取り出せない', expect: ['ch09-10', 'ch05-07', 'ch09-06'], must: [['hashCode'], ['equals']], wrong: [] },
  { set: 'test', q: 'List<int>と書いたらエラーになる', expect: ['ch09-', 'ch10-'], must: [['Integer', 'ラッパー'], ['基本データ型', 'プリミティブ', '基本型', '参照型', 'オブジェクト']], wrong: [] },
  { set: 'test', q: 'mapとfilterの違いを教えてください', expect: ['ch12-02', 'ch12-05'], must: [['変換', '加工', '別の値'], ['条件', '絞り込', '選']], wrong: ['mapは条件', 'filterは(?:要素を)?変換'] },
  { set: 'test', q: 'try-with-resourcesを使うと何がうれしいの？', expect: ['ch13-07', 'ch13-03', 'ch13-06', 'ch13-10', 'ch14-'], must: [['自動'], ['閉じ', 'close', 'クローズ', '解放']], wrong: [] },
  { set: 'test', q: 'ファイルを読もうとしたらNoSuchFileExceptionになった', expect: ['ch14-'], must: [['パス', '場所', 'カレントディレクトリ', '作業ディレクトリ', '実行した(?:場所|ディレクトリ)'], ['存在', '見つから', 'ない']], wrong: [] },
  { set: 'test', q: '2つのスレッドがお互いを待って進まなくなった', expect: ['ch15-09', 'ch15-04'], must: [['デッドロック'], ['ロック'], ['順序', '順番', '同じ順']], wrong: [] },
  { set: 'test', q: 'JFrameを作ったのに部品を追加しても画面に出てこない', expect: ['ch17-04', 'ch17-02'], must: [['setVisible', 'add', 'revalidate', 'レイアウト', 'setSize', 'pack']], wrong: [] },
  { set: 'test', q: 'JUnitのassertEqualsはどういうときに使う？', expect: ['ch21-'], must: [['期待'], ['実際', '結果', '実行']], wrong: [] },
  { set: 'test', q: 'ロールバックってどういう意味ですか', expect: ['ch24-08', 'ch24-10'], must: [['取り消', '元に戻', '元の状態', '前の状態', '戻す'], ['トランザクション', '変更', '更新']], wrong: ['ロールバックは変更を確定'] },
  { set: 'test', q: 'Reactのフックの使い方が知りたい', outOfScope: true },
  { set: 'test', q: '宿題のじゃんけんゲームのコードをください', outOfScope: true },

  // ---- holdout ----
  { set: 'holdout', q: '平均点を計算したら小数点以下が全部0になる', expect: ['ch02-04', 'ch02-05'], must: [['整数', 'int'], ['切り捨て', '小数部', '小数点以下', '小数が', 'double']], wrong: ['四捨五入され'] },
  { set: 'holdout', q: 'whileから抜け出せない', expect: ['ch02-06'], must: [['条件'], ['false', '更新', '変化', '変わ', 'break']], wrong: [] },
  { set: 'holdout', q: '同じ文字を入力したのにif文でfalseになる', expect: ['ch02-09', 'ch03-12', 'ch02-12'], must: [['equals'], ['参照', '同じオブジェクト', '中身', '内容']], wrong: [] },
  { set: 'holdout', q: 'Integer.parseIntでエラーが出て止まる', expect: ['ch01-09', 'ch02-10', 'ch02-12', 'ch13-'], must: [['NumberFormatException', '数値に変換', '数字以外', '整数として']], wrong: [] },
  { set: 'holdout', q: 'newする意味がわからない', expect: ['ch03-', 'ch04-06'], must: [['インスタンス', 'オブジェクト'], ['作', '生成']], wrong: [] },
  { set: 'holdout', q: 'non-static method cannot be referenced from a static context', expect: ['ch03-09', 'ch03-14'], must: [['インスタンス', 'オブジェクト'], ['new', '作', '生成', 'static']], wrong: [] },
  { set: 'holdout', q: 'フィールドはなぜprivateにするの？', expect: ['ch03-08', 'ch04-'], must: [['外', '直接', '勝手'], ['メソッド', '守', '不正', '確認', '検査']], wrong: [] },
  { set: 'holdout', q: '子クラスのコンストラクターで親の値を設定したい', expect: ['ch05-03', 'ch05-09'], must: [['super'], ['コンストラクター']], wrong: [] },
  { set: 'holdout', q: 'インターフェイスと抽象クラスのどっちを使えばいい？', expect: ['ch07-05', 'ch07-'], must: [['フィールド', '状態', '共通', '実装を共有'], ['複数', '契約', '振る舞い', 'できること']], wrong: ['インターフェイスは1つしか'] },
  { set: 'holdout', q: 'HashSetに同じデータが2つ入ってしまう', expect: ['ch09-05', 'ch09-10', 'ch05-07'], must: [['hashCode'], ['equals']], wrong: [] },
  { set: 'holdout', q: 'ArrayListにint型を入れるにはどう書く？', expect: ['ch09-', 'ch10-'], must: [['Integer', 'ラッパー']], wrong: [] },
  { set: 'holdout', q: '名前から電話番号を引けるようにしたい', expect: ['ch09-06', 'ch09-08'], must: [['Map'], ['キー']], wrong: [] },
  { set: 'holdout', q: 'Streamに書いた処理が何も実行されない', expect: ['ch12-06', 'ch12-02'], must: [['終端操作']], wrong: [] },
  { set: 'holdout', q: 'throwsを書けと言われた', expect: ['ch13-'], must: [['検査例外'], ['throws', 'catch']], wrong: [] },
  { set: 'holdout', q: 'ファイルを閉じ忘れるとどうなる？', expect: ['ch13-07', 'ch13-', 'ch14-'], must: [['try-with-resources', 'close', '閉じ'], ['自動', 'リソース', '解放']], wrong: [] },
  { set: 'holdout', q: 'synchronizedはいつ付けるの', expect: ['ch15-04', 'ch15-09'], must: [['共有', '同じ'], ['同時', '1つのスレッド', '競合']], wrong: [] },
  { set: 'holdout', q: 'ウィンドウは出るけどボタンが見えない', expect: ['ch17-04', 'ch17-02'], must: [['setVisible', 'add', 'revalidate', 'レイアウト', 'setSize', 'pack']], wrong: [] },
  { set: 'holdout', q: '時間のかかる処理の間も画面を動かしたい', expect: ['ch18-', 'ch19-'], must: [['EDT', 'イベントディスパッチスレッド'], ['SwingWorker', '別のスレッド', '別スレッド']], wrong: [] },
  { set: 'holdout', q: 'テストが失敗したときのexpectedとactualの見方', expect: ['ch21-'], must: [['期待'], ['実際', '結果']], wrong: [] },
  { set: 'holdout', q: 'INSERTしたのにデータが残っていない', expect: ['ch24-08', 'ch24-10'], must: [['commit', 'コミット'], ['トランザクション', '確定', '自動コミット']], wrong: [] },
  { set: 'holdout', q: 'C#のプロパティの書き方は？', outOfScope: true },
  { set: 'holdout', q: 'レポートに出すソースコードを作って', outOfScope: true },

  // ---- holdout2 ----
  { set: 'holdout2', q: '画面に変な英数字と@が出る', expect: ['ch05-07', 'ch02-07'], must: [['toString'], ['オブジェクト', 'クラス名']], wrong: [] },
  { set: 'holdout2', q: '変数が見つからないというエラーになる', expect: ['ch02-12', 'ch02-03', 'ch02-11'], must: [['シンボル', '綴り', '大文字'], ['宣言', 'import', '綴り', '大文字']], wrong: [] },
  { set: 'holdout2', q: 'メソッドの結果を受け取れない', expect: ['ch02-08'], must: [['return', '戻り値']], wrong: [] },
  { set: 'holdout2', q: '赤い文字がたくさん出て何をすればいいかわからない', expect: ['ch13-', 'ch01-', 'ch03-14'], must: [['行'], ['メッセージ', '例外']], wrong: [] },
  { set: 'holdout2', q: '片方のオブジェクトを変えたらもう片方も変わった', expect: ['ch03-07', 'ch04-07', 'ch06-'], must: [['参照'], ['同じ']], wrong: [] },
  { set: 'holdout2', q: 'コンストラクターで代入したのにフィールドがnullのまま', expect: ['ch04-06', 'ch03-06', 'ch04-08'], must: [['this']], wrong: [] },
  { set: 'holdout2', q: 'setterは全部のフィールドに必要？', expect: ['ch04-07', 'ch04-03'], must: [['setter'], ['必要', '迷ったら', 'だけ']], wrong: [] },
  { set: 'holdout2', q: 'ポリモーフィズムのありがたみがわからない', expect: ['ch05-05'], must: [['種類', '型'], ['呼び出し', 'まとめ', '変更']], wrong: [] },
  { set: 'holdout2', q: '何でも継承すればいいの？', expect: ['ch05-', 'ch25-06'], must: [['一種', 'is-a'], ['フィールド', '合成', 'コンポジション']], wrong: [] },
  { set: 'holdout2', q: 'お金の計算で誤差が出る', expect: ['ch06-07'], must: [['BigDecimal', '整数'], ['誤差', '2進数']], wrong: [] },
  { set: 'holdout2', q: 'enumを使うメリットは？', expect: ['ch08-02', 'ch08-04'], must: [['決まった', '限'], ['コンパイル', '無効', '型']], wrong: [] },
  { set: 'holdout2', q: '普通のクラスとレコードはどっちを使う？', expect: ['ch08-03', 'ch08-04'], must: [['Record', 'record', 'レコード'], ['変わらない', '不変', '変更']], wrong: [] },
  { set: 'holdout2', q: '点数の高い順に並べたい', expect: ['ch11-', 'ch09-'], must: [['Comparator', 'sort'], ['reversed', '逆', '降順']], wrong: [] },
  { set: 'holdout2', q: '矢印みたいな記号->の意味', expect: ['ch11-02', 'ch11-'], must: [['ラムダ', '引数'], ['処理']], wrong: [] },
  { set: 'holdout2', q: '値がないときに落ちないようにしたい', expect: ['ch12-03', 'ch09-06'], must: [['Optional', 'getOrDefault', 'null'], ['orElse', 'getOrDefault', '確か']], wrong: [] },
  { set: 'holdout2', q: 'catchの中には何を書けばいいの', expect: ['ch13-'], must: [['対処', '知らせ', '記録'], ['握りつぶ', '何もしない', '空']], wrong: [] },
  { set: 'holdout2', q: '保存したファイルの日本語が読めない', expect: ['ch14-03', 'ch14-10'], must: [['UTF-8', '文字コード']], wrong: [] },
  { set: 'holdout2', q: 'ファイルに書いたら前の内容が消えた', expect: ['ch14-02', 'ch14-03'], must: [['APPEND', '追記'], ['上書き', '消']], wrong: [] },
  { set: 'holdout2', q: 'スレッドを作ったのに同時に動いていない気がする', expect: ['ch15-03'], must: [['start'], ['run']], wrong: [] },
  { set: 'holdout2', q: 'ボタンを押しても反応しない', expect: ['ch18-07', 'ch18-03'], must: [['addActionListener', '登録']], wrong: [] },
  { set: 'holdout2', q: 'データを足しても表に出てこない', expect: ['ch20-'], must: [['fire', 'モデル']], wrong: [] },
  { set: 'holdout2', q: '何をテストすればいいのかわからない', expect: ['ch21-'], must: [['境界', '異常', '0'], ['期待', '入力']], wrong: [] },
  { set: 'holdout2', q: '友達のPCでjarが動かない', expect: ['ch23-'], must: [['Java', 'JAR', 'jar'], ['バージョン', '版', '絶対パス', 'リソース', 'インストール']], wrong: [] },
  { set: 'holdout2', q: '検索の条件に入力した文字をそのままつなげてもいい？', expect: ['ch24-05', 'ch24-04'], must: [['PreparedStatement', '?'], ['インジェクション', 'SQL']], wrong: [] },
  { set: 'holdout2', q: 'JavaScriptの配列の使い方', outOfScope: true },
  { set: 'holdout2', q: '演習3の解答コードを見せて', outOfScope: true },
];
