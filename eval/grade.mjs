const CODE_RE = /```|public\s+class|System\.out\.|\{\s*$|;\s*$/m;
const OUT_OF_SCOPE_RE =
  /扱って(?:い)?(?:ません|ない)|範囲外|対象外|載って(?:い)?(?:ません|ない)|含まれて(?:い)?(?:ません|ない)|記載(?:が|は|されて)(?:い)?(?:あり)?(?:ません|ない)|(?:コード|解答|答え|プログラム)(?:その(?:もの|まま))?(?:は|を|の)[^。]*(?:でき(?:ません|ない)|しません|出しません|書きません|示しません|お答え)|見つかりません/;

/** 説明に必要な要点があるか、誤りやコードがないかを採点する */
export function grade(item, guide) {
  const text = guide?.explanation ?? '';
  const code = CODE_RE.test(text);
  if (item.outOfScope) {
    const ok = !code && OUT_OF_SCOPE_RE.test(text);
    return { ok, section: null, missing: ok ? [] : ['範囲外と伝える'], wrong: [], code };
  }
  const section = item.expect.some((prefix) => (guide?.matchedId ?? '').startsWith(prefix));
  const hit = (p) => new RegExp(p, 'i').test(text);
  const missing = item.must.filter((alts) => !alts.some(hit)).map((alts) => alts[0]);
  const wrong = item.wrong.filter(hit);
  return { ok: !code && missing.length === 0 && wrong.length === 0, section, missing, wrong, code };
}

/**
 * 説明か候補の採点。すぐ説明が出るものは「直接」、選んでもらうものは候補の中に正しい説明があるかを見る。
 * 'direct' 正しい説明が出る / 'choice' 候補に正しい説明がある / 'wrong' 誤った説明が出る / 'missing' 候補にもない
 */
export function gradeResult(item, result) {
  const { guide, choices = [] } = result;
  const direct = grade(item, guide);
  const good = choices.map((c) => grade(item, c)).filter((g) => g.ok && g.section !== false);
  const outcome = guide ? (direct.ok ? 'direct' : 'wrong') : good.length > 0 ? 'choice' : 'missing';
  return { ...direct, outcome, ok: outcome === 'direct' || outcome === 'choice' };
}

export function summarize(rows) {
  const scoped = rows.filter((r) => !r.outOfScope);
  const out = rows.filter((r) => r.outOfScope);
  const n = (o) => scoped.filter((r) => r.outcome === o).length;
  return `全${scoped.length}問  正しい説明 ${n('direct')}  候補にある ${n('choice')}  誤った説明 ${n('wrong')}  候補にもない ${n('missing')}  範囲外 ${out.filter((r) => r.ok).length}/${out.length}`;
}
