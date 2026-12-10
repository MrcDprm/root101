import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolveStates, translationDiff } from '@root101/cekirdek';
import { findOverlaps, outOfBounds, sceneShapes, tagRect } from '@root101/cizim';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { findTopic, catalogTopics, catalogUnits, courseOfUnit } from '../icerik/katalog.ts';
import { topics } from '../icerik/index.ts';
import { frameToScene, translateLabels, validateFrame } from '../src/lib/ag.ts';
import { encodeFrame } from '../src/lib/cerceve.ts';
import { buildTimeline, generatorErrors, generators, textKeyOf } from '../src/lib/hesap/index.ts';
import type { ComputedTopic, NetworkTopic, SceneTopic, SequenceTopic, StackTopic } from '../src/lib/konu.ts';
import { layerNameWidth, stackHeight, stackShapes, stackView, stackViewBox, STACK } from '../src/lib/yigin.ts';
import { NARROW, sequenceLayout, sequenceOutOfBounds, sequenceShapes, sequenceView, stateNames, validateSequence } from '../src/lib/sira.ts';
import { topicTextSchema } from '../src/lib/metin-semasi.ts';
import { HEADER_NARROW, HEADER_WIDE, headerCells, overflowingCells } from '../src/lib/baslik.ts';
import { headerOf } from '../src/lib/hesap/parcalama.ts';
import { signalOf } from '../src/lib/hesap/hatkodlama.ts';
import { chartOf } from '../src/lib/hesap/tikaniklik.ts';
import { CHART_NARROW, CHART_WIDE, chartHeight, chartTextShapes, legendLayout } from '../src/lib/grafik.ts';
import { LEGEND_IDS } from '../src/components/sahneler/GrafikSahnesi.tsx';
import { bitWidth, labelPosition, labelWidth, rowRect, SIGNAL_NARROW, SIGNAL_ROWS, SIGNAL_WIDE } from '../src/lib/sinyal.ts';
import { focusIds, stepFocusRects, tagScaleFor } from '../src/lib/odak.ts';
import { labName, labVariants, runStackLab } from '../src/lib/yigin-deney.ts';
import { JOBS, mapping, mappingShapes, MAP, MAPPING_PARTS, nameWidth, protoWidth, tcpBox, tcpipPart, TCPIP_LAYERS } from '../src/lib/esleme.ts';
import { csma, CSMA_NARROW, CSMA_VARIANTS, CSMA_WIDE, ticks, viewHeightOf } from '../src/lib/csma.ts';
import { CSMA_PARTS } from '../src/components/sahneler/CarpismaSahnesi.tsx';
import { fill } from '../src/i18n/ui.ts';

const LANGS = ['tr', 'en'] as const;

function readText(textPath: string, lang: string) {
  const file = fileURLToPath(new URL(`../icerik/${textPath}/${lang}.mdx`, import.meta.url));
  const match = /^---\r?\n([\s\S]*?)\r?\n---/.exec(readFileSync(file, 'utf-8'));
  if (!match) throw new Error(`${file}: ön bilgi bulunamadı`);
  return topicTextSchema.parse(parse(match[1] ?? ''));
}

// Yazım kuralları: tırnak, parantez ve şapkalı harf kullanılmaz.
const STYLE = /[()"“”«»âÂ]/;

// Konunun verebileceği bütün adım kimlikleri: elle yazılan konularda zaman çizelgesindekiler, hesaplananlarda üreticinin
// listesi. Deneyi olan yığın konularında bütün birleşimlerinkiler; OSI'de TLS'siz adımların kimliği farklıdır.
const stepIdsOf = (topic: NetworkTopic): readonly string[] =>
  topic.kind === 'hesap'
    ? generators[topic.generator].stepIds
    : topic.kind === 'yigin' && topic.lab
      ? [...new Set(labVariants(topic.lab).flatMap((l) => runStackLab(l).timeline.steps.map((s) => s.id)))]
      : topic.kind === 'esleme'
        ? [...new Set(JOBS.flatMap((j) => mapping(j).timeline.steps.map((s) => s.id)))]
        : topic.kind === 'carpisma'
          ? [...new Set(CSMA_VARIANTS.flatMap((p) => csma(p).timeline.steps.map((s) => s.id)))]
          : topic.timeline.steps.map((s) => s.id);

describe.each(topics.map((t) => [t.slug, t] as const))('%s metinleri', (_slug, topic) => {
  const ids = stepIdsOf(topic);

  it.each(LANGS)('%s metninde her adımın başlığı ve metni var, fazlası yok', (lang) => {
    const text = readText(topic.textPath, lang);
    expect(Object.keys(text.adimlar).sort()).toEqual([...ids].sort());
  });

  // Sayfa adım metnini kimliğin sonundaki -sayı atılmış haliyle arar; ttl-1 gibi bir kimlik ttl metnini arar.
  it.each(LANGS)('%s metninde sayfanın aradığı her adım metni var', (lang) => {
    const text = readText(topic.textPath, lang);
    expect([...new Set(ids.map(textKeyOf))].filter((k) => !text.adimlar[k])).toEqual([]);
  });

  it.each(LANGS)('%s metni yazım kurallarına uyuyor', (lang) => {
    const text = readText(topic.textPath, lang);
    const all = [
      text.baslik,
      text.tanim,
      ...Object.values(text.adimlar).flatMap((a) => [a.baslik, a.metin]),
      text.cozumluSoru.soru,
      text.cozumluSoru.cevap,
      ...text.cozumluSoru.adimlar,
      ...text.sorular.flatMap((q) => [q.soru, q.aciklama, ...q.secenekler]),
      ...Object.values(text.cihazlar).flatMap((c) => [c.ad, c.rol]),
      ...Object.values(text.hatalar),
      ...Object.values(text.durumlar),
      ...Object.values(text.cerceveler),
      ...Object.values(text.etiketler),
      ...(text.girdi ? [text.girdi.etiket, text.girdi.ipucu] : []),
    ];
    expect(all.filter((s) => STYLE.test(s))).toEqual([]);
  });

  it('konu katalogda var, önkoşul ve ilgili konular da katalogda', () => {
    expect(findTopic(topic.slug)).toBeDefined();
    const missing = [...(topic.requires ?? []), ...(topic.related ?? [])].filter((s) => !findTopic(s));
    expect(missing).toEqual([]);
  });

  // Çekirdeğin eksik çeviri kontrolü: anahtarlar, liste uzunlukları, doğru cevaplar ve süre iki dilde aynı olmalı.
  it('İngilizce metin Türkçeyle aynı yapıda, eksik çeviri yok', () => {
    expect(translationDiff(readText(topic.textPath, 'tr'), readText(topic.textPath, 'en'))).toEqual([]);
  });
});

// Karar 003: konunun dersi ünitesinin aralığına uyar, metinleri icerik/<ders>/<ünite>/<konu>/ klasöründedir.
describe('konuların dersi ve klasörü', () => {
  it('her ünite tek bir derse düşer ve dersler bütün üniteleri kapsar', () => {
    expect(catalogUnits.map((_, i) => courseOfUnit(i + 1)).filter((c) => c === undefined)).toEqual([]);
    expect(courseOfUnit(0)).toBeUndefined();
    expect(courseOfUnit(catalogUnits.length + 1)).toBeUndefined();
    expect(courseOfUnit(7)).toBe('ag');
    expect(courseOfUnit(14)).toBe('guvenlik');
  });

  it('her konunun dersi ünitesine, klasörü dersine ve ünitesine uyuyor', () => {
    const problems = topics.flatMap((t) => {
      const c = findTopic(t.slug);
      if (!c) return [`${t.slug}: katalogda yok`];
      const unitNo = catalogUnits.indexOf(c.unit) + 1;
      const out: string[] = [];
      if (courseOfUnit(unitNo) !== t.course) out.push(`${t.slug}: ${unitNo}. ünite ${courseOfUnit(unitNo)} dersinde, konu ${t.course} diyor`);
      if (t.textPath !== `${t.course}/${c.unit.slug}/${t.slug}`) out.push(`${t.slug}: klasör ${t.textPath}`);
      return out;
    });
    expect(problems).toEqual([]);
  });
});

const sceneTopics = topics.filter((t): t is SceneTopic => t.kind === 'masa');
const computedTopics = topics.filter((t): t is ComputedTopic => t.kind === 'hesap');

describe.each(sceneTopics.map((t) => [t.slug, t] as const))('%s sahnesi', (_slug, topic) => {
  const states = resolveStates(topic.timeline);
  const ids = topic.timeline.steps.map((s) => s.id);

  it('her adımın verisi geçerli', () => {
    const refs = Object.keys(topic.frames ?? {});
    expect(states.flatMap((s, i) => validateFrame(topic.scene, s, refs).map((e) => `${ids[i]}: ${e}`))).toEqual([]);
  });

  it('çerçeveler baytlara hatasız çevriliyor', () => {
    for (const f of Object.values(topic.frames ?? {})) expect(() => encodeFrame(f)).not.toThrow();
  });

  it.each(LANGS)('%s metninde sahnedeki her cihazın adı ve rolü, her çerçevenin adı var', (lang) => {
    const text = readText(topic.textPath, lang);
    const devices = topic.scene.devices.filter((d) => d.kind !== 'notebook' && d.kind !== 'mug').map((d) => d.id);
    expect(devices.filter((id) => !text.cihazlar[id])).toEqual([]);
    expect(Object.keys(topic.frames ?? {}).filter((ref) => !text.cerceveler[ref])).toEqual([]);
    // Kasa hub olarak çizilen adımlarda bilgi kartı hub kaydını gösterir.
    if (states.some((s) => frameToScene(topic.scene, s).devices.some((d) => d.model === 'hub'))) expect(text.cihazlar.hub).toBeDefined();
  });

  it.each(LANGS)('%s metninde paket etiketlerinin hepsinin karşılığı ya da dilden bağımsız bir yazısı var', (lang) => {
    const text = readText(topic.textPath, lang);
    const labels = new Set(states.flatMap((s) => frameToScene(topic.scene, s).packets.flatMap((p) => (p.label ? [p.label] : []))));
    // Etiket ya dil dosyasında çevrilir ya da ping, ARP ? gibi iki dilde aynı yazılır; Türkçe bir kelime çevrilmeden kalmamalı.
    const NEUTRAL = /^(ping|ARP \?)$/;
    expect([...labels].filter((l) => !text.etiketler[l] && !NEUTRAL.test(l))).toEqual([]);
  });

  it('her kablonun switch portu yazılı ve portlar tekrar etmiyor', () => {
    const ports = topic.scene.cables.map((c) => c.port);
    expect(ports.every((p) => typeof p === 'number' && p >= 1 && p <= 8)).toBe(true);
    expect(new Set(ports).size).toBe(ports.length);
  });

  it.each(ids.map((id, i) => [id, i] as const))('%s adımında telefonda da çakışma yok, odaktaki etiketler görüntüde', (_id, i) => {
    const view = stepFocusRects(topic.scene, topic.timeline)[i];
    if (!view) throw new Error('odak bölgesi yok');
    const scale = tagScaleFor(view.width);
    const spec = frameToScene(topic.scene, states[i] ?? {});
    // Paket etiketinin uzunluğu dile göre değişir; iki dilde de sığmalı.
    for (const lang of LANGS) {
      const translated = translateLabels(spec, readText(topic.textPath, lang).etiketler);
      const shapes = sceneShapes(translated, scale);
      expect(findOverlaps(shapes)).toEqual([]);
      expect(outOfBounds(translated, shapes)).toEqual([]);
    }
    const focused = focusIds(topic.scene, states[i - 1], states[i] ?? {}, Object.keys(topic.timeline.steps[i]?.patch ?? {}));
    const cut = spec.tags
      .filter((t) => t.for && focused.includes(t.for))
      .filter((t) => {
        const r = tagRect(t, spec.projection, scale);
        return r.x < view.x || r.y < view.y || r.x + r.width > view.x + view.width || r.y + r.height > view.y + view.height;
      })
      .map((t) => t.id);
    expect(cut).toEqual([]);
  });

  it.each(ids.map((id, i) => [id, i] as const))('%s adımının sonunda hiçbir şey üst üste binmiyor', (_id, i) => {
    for (const lang of LANGS) {
      const spec = translateLabels(frameToScene(topic.scene, states[i] ?? {}), readText(topic.textPath, lang).etiketler);
      const shapes = sceneShapes(spec);
      expect(findOverlaps(shapes)).toEqual([]);
      expect(outOfBounds(spec, shapes)).toEqual([]);
    }
  });
});

describe.each(computedTopics.map((t) => [t.slug, t] as const))('%s hesabı', (_slug, topic) => {
  it('örnek girdi geçerli ve adımlar üretiliyor', () => {
    expect(buildTimeline(topic.generator, topic.input).ok).toBe(true);
  });

  it.each(LANGS)('%s metninde girdi kutusu ve her hata kodu için mesaj var', (lang) => {
    const text = readText(topic.textPath, lang);
    expect(text.girdi).toBeDefined();
    expect(generatorErrors[topic.generator].filter((code) => !text.hatalar[code])).toEqual([]);
  });

  it.each(LANGS)('%s metnindeki her {yer} üreticinin verdiği bir değer', (lang) => {
    const text = readText(topic.textPath, lang);
    const built = buildTimeline(topic.generator, topic.input);
    if (!built.ok) throw new Error('örnek girdi geçersiz');
    const states = resolveStates(built.timeline);
    // Her metnin yerleri, o metni kullanan adımların değerlerinde bulunmalı.
    const missing: string[] = [];
    built.timeline.steps.forEach((s, i) => {
      const vars = Object.values(states[i] ?? {}).find((e) => e.kind === 'vars') ?? {};
      const text_ = text.adimlar[textKeyOf(s.id)];
      const used = [...`${text_?.baslik ?? ''} ${text_?.metin ?? ''}`.matchAll(/\{(\w+)\}/g)].map((m) => m[1] ?? '');
      for (const k of used) if (!(k in vars)) missing.push(`${s.id}: {${k}}`);
    });
    expect(missing).toEqual([]);
  });

  // Başlık yapısı olan konular: her adımda ad ve değer, masaüstünde ve telefonda kutusuna sığmalı.
  // Uç girdiler en uzun değerleri üretir, örneğin 65535 baytlık Total Length.
  it('başlık yapısı varsa her adımda yazılar kutulara sığıyor, uç girdilerle de', () => {
    const inputs = topic.generator === 'parcalama' ? [topic.input, 'boy=28;mtu=68', 'boy=11860;mtu=1500', 'boy=65535;mtu=65535'] : [topic.input];
    const problems: string[] = [];
    for (const input of inputs) {
      const built = buildTimeline(topic.generator, input);
      if (!built.ok) throw new Error(`geçersiz girdi: ${input}`);
      resolveStates(built.timeline).forEach((s, i) => {
        const header = headerOf(s);
        if (!header) return;
        const cells = headerCells(header.frame, 0);
        for (const [name, layout] of [['geniş', HEADER_WIDE], ['dar', HEADER_NARROW]] as const) {
          problems.push(...overflowingCells(cells, layout).map((id) => `${input}, ${i + 1}. adım, ${name}: ${id}`));
        }
      });
    }
    expect(problems).toEqual([]);
  });

  // Sinyal sahnesi: satır adları yerine sığar, satırlar üst üste binmez, en uzun dizide de bit rakamı okunur genişlikte kalır.
  it.each(LANGS)('%s metniyle sinyal sahnesi varsa yazılar ve satırlar yerinde', (lang) => {
    const built = buildTimeline(topic.generator, topic.input);
    if (!built.ok) throw new Error('örnek girdi geçersiz');
    const signal = signalOf(resolveStates(built.timeline)[0] ?? {});
    if (!signal) return;
    const text = readText(topic.textPath, lang);
    const problems: string[] = [];
    for (const [name, l] of [['geniş', SIGNAL_WIDE], ['dar', SIGNAL_NARROW]] as const) {
      const rects = SIGNAL_ROWS.map((r) => rowRect(l, r));
      rects.forEach((r, i) => {
        const next = rects[i + 1];
        if (next && r.y + r.height + l.labelAbove > next.y) problems.push(`${name}: ${SIGNAL_ROWS[i]} satırı sonrakine değiyor`);
      });
      for (const row of SIGNAL_ROWS) {
        const label = text.satirlar[row];
        if (!label) problems.push(`${row}: satır adı yok`);
        if (!text.cihazlar[row]) problems.push(`${row}: açıklama yok`);
        const room = l.labelAbove > 0 ? l.right - labelPosition(l, row).x : l.left - labelPosition(l, row).x - 8;
        if (label && labelWidth(label, l) > room) problems.push(`${name}: ${row} adı sığmıyor`);
      }
      if (bitWidth(l, 16) < l.bitFont * 0.6 + 8) problems.push(`${name}: 16 bitte rakam sığmıyor`);
    }
    for (const key of ['gecis', 'duz']) if (!text.satirlar[key]) problems.push(`${key}: tablo sütunu adı yok`);
    expect(problems).toEqual([]);
  });

  // Grafik sahnesi: kayıp etiketleri, eksen adı ve açıklamalar uç girdilerle de birbirine değmez, görüntüde kalır.
  // En yakın iki kayıp ve en yüksek pencere en zor durumlardır.
  it.each(LANGS)('%s metniyle grafik sahnesi varsa yazılar üst üste binmiyor', (lang) => {
    const text = readText(topic.textPath, lang);
    const inputs =
      topic.generator === 'tikaniklik'
        ? [topic.input, 'esik=32;ack=0;zaman=0', 'esik=2;ack=1;zaman=8', 'esik=8;ack=19;zaman=12', 'esik=16;ack=11;zaman=4']
        : [topic.input];
    const problems: string[] = [];
    for (const input of inputs) {
      const built = buildTimeline(topic.generator, input);
      if (!built.ok) throw new Error(`geçersiz girdi: ${input}`);
      const chart = chartOf(resolveStates(built.timeline).at(-1) ?? {});
      if (!chart) continue;
      for (const [name, l] of [['geniş', CHART_WIDE], ['dar', CHART_NARROW]] as const) {
        const legend = legendLayout(l, LEGEND_IDS.map((id) => ({ id, text: text.satirlar[id] ?? '' })));
        const shapes = chartTextShapes(l, chart.rounds, text.satirlar, legend);
        problems.push(...findOverlaps(shapes).map((o) => `${input}, ${name}: ${o.join(' ile ')}`));
        const height = chartHeight(legend);
        for (const s of shapes) {
          if (s.parts.some((p) => p.some(([x, y]) => x < 0 || y < 0 || x > l.width || y > height))) problems.push(`${input}, ${name}: ${s.id} dışarıda`);
        }
      }
    }
    for (const id of [...LEGEND_IDS, 'uc-ack', 'zaman', 'tur']) if (topic.generator === 'tikaniklik' && !text.satirlar[id]) problems.push(`${id}: ad yok`);
    for (const id of [...LEGEND_IDS, 'uc-ack', 'zaman']) if (topic.generator === 'tikaniklik' && !text.cihazlar[id]) problems.push(`${id}: açıklama yok`);
    expect(problems).toEqual([]);
  });

  it('sahnesi varsa her adımın sonunda çakışma yok, en büyük maliyetlerle de', () => {
    for (const input of [topic.input, topic.input.replace(/=\d+/g, '=99')]) {
      const built = buildTimeline(topic.generator, input);
      if (!built.ok || !built.scene) return;
      const states = resolveStates(built.timeline);
      // Telefonda sahnenin tamamı görünür, etiketler okunur kalsın diye büyütülür; o boyutta da çakışma olmamalı.
      const phoneScale = tagScaleFor(built.scene.width);
      const problems = states.flatMap((s, i) =>
        [1, phoneScale].flatMap((scale) => {
          const spec = frameToScene(built.scene as NonNullable<typeof built.scene>, s);
          const shapes = sceneShapes(spec, scale);
          const where = `${i + 1}. adım, etiket ${scale.toFixed(2)} kat`;
          return [...findOverlaps(shapes).map((o) => `${where}: ${o.join(' ile ')}`), ...outOfBounds(spec, shapes).map((id) => `${where}: ${id} dışarıda`)];
        }),
      );
      expect(problems).toEqual([]);
    }
  });
});

const sequenceTopics = topics.filter((t): t is SequenceTopic => t.kind === 'sira');

describe.each(sequenceTopics.map((t) => [t.slug, t] as const))('%s şeması', (_slug, topic) => {
  const states = resolveStates(topic.timeline);
  const ids = topic.timeline.steps.map((s) => s.id);
  const refs = Object.keys(topic.frames ?? {});

  it('her adımın verisi geçerli, çerçeveler baytlara hatasız çevriliyor', () => {
    expect(states.flatMap((s, i) => validateSequence(topic.sequence, s, refs).map((e) => `${ids[i]}: ${e}`))).toEqual([]);
    for (const f of Object.values(topic.frames ?? {})) expect(() => encodeFrame(f)).not.toThrow();
  });

  it.each(LANGS)('%s metninde her cihazın, çerçevenin ve durumun açıklaması var', (lang) => {
    const text = readText(topic.textPath, lang);
    expect(topic.sequence.lanes.filter((l) => !text.cihazlar[l.id]).map((l) => l.id)).toEqual([]);
    expect(refs.filter((ref) => !text.cerceveler[ref])).toEqual([]);
    expect(stateNames(states).filter((s) => !text.durumlar[s])).toEqual([]);
  });

  it('her mesaj oku bir adımda çizilir ve bir sonraki adımda yerinde kalır', () => {
    const last = sequenceView(states.at(-1) ?? {});
    expect(last.messages.filter((m) => m.t < 1).map((m) => m.id)).toEqual([]);
  });

  // Durum ve cihaz adları dile göre değişir; çakışma her iki dilin adlarıyla, geniş ve dar düzende denetlenir.
  it.each(LANGS.flatMap((lang) => [false, true].map((narrow) => [lang, narrow] as const)))(
    '%s metniyle, dar düzen %s, hiçbir adımda üst üste binme yok',
    (lang, narrow) => {
      const text = readText(topic.textPath, lang);
      const names = Object.fromEntries(Object.entries(text.cihazlar).map(([id, c]) => [id, c.ad]));
      const layout = sequenceLayout(topic.sequence, narrow);
      const problems = states.flatMap((s, i) => {
        const shapes = sequenceShapes(topic.sequence, layout, sequenceView(s), names);
        return [
          ...findOverlaps(shapes).map((o) => `${ids[i]}: ${o.join(' ile ')}`),
          ...sequenceOutOfBounds(layout, shapes).map((id) => `${ids[i]}: ${id} dışarıda`),
        ];
      });
      expect(problems).toEqual([]);
    },
  );

  it('dar düzen telefon genişliğine yakın, yazılar küçülmüyor', () => {
    expect(NARROW.width).toBeLessThanOrEqual(360);
    expect(NARROW.font).toBeGreaterThanOrEqual(10.5);
  });
});

const stackTopics = topics.filter((t): t is StackTopic => t.kind === 'yigin');
// Deneyi olan yığın konusunda bütün protokol birleşimleri denetlenir; ders bunlardan biridir.
const stackRuns = stackTopics.flatMap((t) =>
  t.lab
    ? labVariants(t.lab).map((l) => {
        const run = runStackLab(l);
        return [`${t.slug} ${labName(l)}`, { ...t, ...run }, run.vars] as const;
      })
    : [[t.slug, t, {}] as const],
);

describe.each(stackRuns)('%s yığını', (_name, topic, vars) => {
  const states = resolveStates(topic.timeline);
  const ids = topic.timeline.steps.map((s) => s.id);
  const refs = Object.keys(topic.frames ?? {});

  it('çerçevenin göründüğü adımdaki bloklar çerçevenin katmanlarıyla aynı boyda', () => {
    const frame = topic.frames?.cerceve;
    if (!frame) throw new Error('çerçeve yok');
    const { spans } = encodeFrame(frame);
    const layerBytes = (i: number) => spans.filter((s) => s.layer === i).reduce((n, s) => n + s.end - s.start, 0);
    // Bloklar çerçevedeki sırayla: Ethernet, IP, taşıma, en üstteki birim ve sondaki FCS. En üstteki birim birden çok
    // katmandan oluşabilir: DNS başlığı ve soruları ya da TLS kayıt başlığı ve şifreli veri.
    const at = states.findIndex((s) => Object.values(s).some((e) => e.kind === 'frame'));
    const shown = stackView(topic.stack, states[at] ?? {}).blocks.map((b) => topic.stack.blocks.find((x) => x.id === b.id)!);
    const top = frame.slice(3).reduce((n, _l, i) => n + layerBytes(i + 3), 0);
    expect(shown.filter((b) => b.id !== 'fcs').map((b) => b.bytes)).toEqual([layerBytes(0), layerBytes(1), layerBytes(2), top]);
    expect(shown.at(-1)?.id).toBe('fcs');
  });

  it.each(LANGS)('%s metninde her adımın başlığı ve metni bu protokollerle eksiksiz doluyor', (lang) => {
    const text = readText(topic.textPath, lang);
    const left = topic.timeline.steps.flatMap((st) => {
      const t = text.adimlar[st.id];
      return t ? [fill(t.baslik, vars), fill(t.metin, vars)].filter((x) => /[{}]/.test(x) || STYLE.test(x)) : [`${st.id}: metin yok`];
    });
    expect(left).toEqual([]);
  });

  it('her adımın verisi geçerli: birim adı, katman ve bloklar tanımlı', () => {
    const blockIds = topic.stack.blocks.map((b) => b.id);
    const problems = states.flatMap((s, i) =>
      Object.entries(s).flatMap(([id, e]) => {
        const where = `${ids[i]}: ${id}`;
        if (e.kind === 'pdu') {
          const layer = Number(e.layer);
          return Number.isInteger(layer) && layer >= 0 && layer < topic.stack.layers.length && (e.side === 0 || e.side === 1) ? [] : [`${where}: katman ya da taraf geçersiz`];
        }
        if (e.kind === 'block') return blockIds.includes(String(e.block)) && ['new', 'read', 'normal'].includes(String(e.state)) ? [] : [`${where}: blok geçersiz`];
        if (e.kind === 'active') return topic.stack.layers.includes(String(e.layer)) ? [] : [`${where}: katman geçersiz`];
        if (e.kind === 'frame') return refs.includes(String(e.ref)) ? [] : [`${where}: çerçeve tanımı yok`];
        if (e.kind === 'terminal') return typeof e.text === 'string' ? [] : [`${where}: metin gerekli`];
        if (e.kind === 'vars') return [];
        return [`${where}: bilinmeyen tür ${String(e.kind)}`];
      }),
    );
    expect(problems).toEqual([]);
    for (const f of Object.values(topic.frames ?? {})) expect(() => encodeFrame(f)).not.toThrow();
  });

  it('her bloğu ekleyen katman konunun katmanlarından biri', () => {
    expect(topic.stack.blocks.filter((b) => !topic.stack.layers.includes(b.layer)).map((b) => b.id)).toEqual([]);
  });

  it.each(LANGS)('%s metninde katman adları kutularına sığıyor', (lang) => {
    const text = readText(topic.textPath, lang);
    const long = topic.stack.layers.map((l) => text.cihazlar[l]?.ad ?? l).filter((ad) => layerNameWidth(ad) > STACK.boxWidth - 12);
    expect(long).toEqual([]);
  });

  it.each(LANGS)('%s metninde her katmanın, bloğun ve birimin adı var', (lang) => {
    const text = readText(topic.textPath, lang);
    const units = [...new Set(states.flatMap((s) => Object.values(s).filter((e) => e.kind === 'pdu').map((e) => String(e.name))))];
    expect([...topic.stack.layers, ...topic.stack.blocks.map((b) => b.id)].filter((id) => !text.cihazlar[id])).toEqual([]);
    expect([...units, ...refs].filter((u) => !text.cerceveler[u])).toEqual([]);
  });

  it.each(LANGS)('%s metniyle hiçbir adımda üst üste binme yok, telefonda birim görünen yarıda', (lang) => {
    const text = readText(topic.textPath, lang);
    const problems = states.flatMap((s, i) => {
      const view = stackView(topic.stack, s);
      const shapes = stackShapes(topic.stack, view, text.cerceveler[view.pdu?.name ?? ''] ?? '');
      const box = stackViewBox(topic.stack, view);
      const unit = shapes.filter((x) => x.id.startsWith('blok-') || x.id === 'bitler' || x.id === 'birim-adi');
      const outside = unit.filter((x) => x.parts.some((part) => part.some(([px, py]) => px < box.x || px > box.x + box.width || py < 0 || py > stackHeight(topic.stack))));
      return [
        ...findOverlaps(shapes).map((o) => `${ids[i]}: ${o.join(' ile ')}`),
        ...outside.map((x) => `${ids[i]}: ${x.id} telefonda görünmüyor`),
      ];
    });
    expect(problems).toEqual([]);
    expect(STACK.half * 2).toBe(STACK.width);
  });
});

const mappingRuns = topics.flatMap((t) => (t.kind === 'esleme' ? JOBS.map((j) => [`${t.slug} ${j}`, t, j] as const) : []));

describe.each(mappingRuns)('%s eşlemesi', (_name, topic, job) => {
  const run = mapping(job);
  const states = resolveStates(run.timeline);

  it.each(LANGS)('%s metninde her adımın başlığı ve metni bu işle eksiksiz doluyor', (lang) => {
    const text = readText(topic.textPath, lang);
    const left = run.timeline.steps.flatMap((st) => {
      const t = text.adimlar[st.id];
      return t ? [fill(t.baslik, run.vars), fill(t.metin, run.vars)].filter((x) => /[{}]/.test(x) || STYLE.test(x)) : [`${st.id}: metin yok`];
    });
    expect(left).toEqual([]);
  });

  it('her adımın verisi geçerli: odak bir TCP/IP katmanı ya da boş, çerçeve tanımlı', () => {
    const problems = states.flatMap((s, i) =>
      Object.entries(s).flatMap(([id, e]) => {
        const where = `${run.timeline.steps[i]?.id}: ${id}`;
        if (e.kind === 'focus') return ['', ...TCPIP_LAYERS].includes(String(e.layer)) ? [] : [`${where}: odak geçersiz`];
        if (e.kind === 'frame') return run.frames[String(e.ref)] ? [] : [`${where}: çerçeve tanımı yok`];
        if (e.kind === 'terminal') return typeof e.text === 'string' ? [] : [`${where}: metin gerekli`];
        if (e.kind === 'vars') return [];
        return [`${where}: bilinmeyen tür ${String(e.kind)}`];
      }),
    );
    expect(problems).toEqual([]);
    for (const f of Object.values(run.frames)) expect(() => encodeFrame(f)).not.toThrow();
  });

  it('her parçanın protokol listesi var, işte kullanılmayan katman boş liste', () => {
    expect(Object.keys(run.spec.protocols).sort()).toEqual([...MAPPING_PARTS].sort());
  });

  it.each(LANGS)('%s metninde adlar ve protokoller kutulara sığıyor, hiçbir şey üst üste binmiyor', (lang) => {
    const text = readText(topic.textPath, lang);
    const names = Object.fromEntries(MAPPING_PARTS.map((id) => [id, text.cihazlar[id]?.ad ?? '']));
    expect(MAPPING_PARTS.filter((id) => !text.cihazlar[id])).toEqual([]);
    const long = [
      ...MAPPING_PARTS.filter((id) => id.startsWith('osi-')).flatMap((id) => [names[id] ?? '', (run.spec.protocols[id] ?? []).join(', ')]).filter((s) => Math.max(nameWidth(s), protoWidth(s)) > MAP.osiWidth - 12),
      ...TCPIP_LAYERS.map(tcpipPart).filter((id) => nameWidth(names[id] ?? '') > MAP.tcpWidth - 2 * MAP.pad),
    ];
    expect(long).toEqual([]);
    const { boxes, inner } = mappingShapes(run.spec, names);
    const inside = (r: { x: number; y: number; width: number; height: number }, b: typeof r) => r.x >= b.x && r.y >= b.y && r.x + r.width <= b.x + b.width && r.y + r.height <= b.y + b.height;
    const out = TCPIP_LAYERS.flatMap((l) =>
      (inner[l] ?? []).filter((s) => !s.parts.every((p) => p.every(([x, y]) => inside({ x, y, width: 0, height: 0 }, { ...tcpBox(l), x: tcpBox(l).x + 1, width: tcpBox(l).width - 2 })))).map((s) => s.id),
    );
    expect(out).toEqual([]);
    expect(findOverlaps(boxes)).toEqual([]);
    expect(TCPIP_LAYERS.flatMap((l) => findOverlaps(inner[l] ?? []))).toEqual([]);
  });
});

const collisionRuns = topics.flatMap((t) => (t.kind === 'carpisma' ? CSMA_VARIANTS.map((p) => [`${t.slug} ${p.length} m ${p.frame} B k ${p.pick.join('-')}`, t, p] as const) : []));

describe.each(collisionRuns)('%s', (_name, topic, params) => {
  const lab = csma(params);
  const states = resolveStates(lab.timeline);

  it.each(LANGS)('%s metninde her adımın başlığı ve metni bu ayarla eksiksiz doluyor', (lang) => {
    const text = readText(topic.textPath, lang);
    const left = lab.timeline.steps.flatMap((st) => {
      const t = text.adimlar[st.id];
      return t ? [fill(t.baslik, lab.vars), fill(t.metin, lab.vars)].filter((x) => /[{}]/.test(x) || STYLE.test(x)) : [`${st.id}: metin yok`];
    });
    expect(left).toEqual([]);
  });

  it('her adımın verisi geçerli: saat ileri gider ve şemanın içinde kalır', () => {
    const clocks = states.map((s) => Number(s.saat?.now));
    expect(clocks.every((c, i) => Number.isFinite(c) && c >= 0 && c <= lab.run.end && (i === 0 || c > (clocks[i - 1] ?? 0)))).toBe(true);
    const kinds = states.flatMap((s) => Object.values(s).map((e) => String(e.kind)));
    expect(kinds.filter((k) => k !== 'vars' && k !== 'clock')).toEqual([]);
  });

  it.each([
    ['geniş', CSMA_WIDE],
    ['dar', CSMA_NARROW],
  ] as const)('%s düzende zaman çentiklerinin yazıları üst üste binmiyor ve sol kenara sığıyor', (_n, v) => {
    const marks = ticks(lab.run.end, v);
    const rects = marks.map((t) => {
      const width = String(t).length * v.tickFont * 0.6;
      const y = v.top + (t / lab.run.end) * v.height;
      return { x: v.left - 8 - width, y: y - v.tickFont + 4, width, height: v.tickFont };
    });
    expect(marks.length).toBeGreaterThan(2);
    expect(marks.length).toBeLessThanOrEqual(v.maxTicks + 1);
    expect(rects.every((r) => r.x >= 2 && r.y + r.height <= viewHeightOf(v))).toBe(true);
    expect(rects.every((r, i) => i === 0 || r.y >= (rects[i - 1]?.y ?? 0) + (rects[i - 1]?.height ?? 0))).toBe(true);
  });

  it.each(LANGS)('%s metninde istasyonların ve kablonun kartı var', (lang) => {
    const text = readText(topic.textPath, lang);
    expect(CSMA_PARTS.filter((id) => !text.cihazlar[id])).toEqual([]);
  });
});

describe('öğrenme yolu kataloğu', () => {
  it('ağ üniteleri başta, sırası ve konuları değişmedi', () => {
    expect(catalogUnits.slice(0, 7).map((u) => u.slug)).toEqual(['01-temeller', '02-katmanli-mimari', '03-fiziksel', '04-veri-bagi', '05-ag', '06-tasima', '07-uygulama']);
    expect(catalogUnits.slice(0, 7).flatMap((u) => u.topics)).toHaveLength(56);
  });

  it('konu adresleri tekrar etmiyor ve sitenin kendi sayfalarıyla çakışmıyor', () => {
    const slugs = catalogTopics.map((t) => t.slug);
    expect(slugs.length - new Set(slugs).size).toBe(0);
    expect(slugs.filter((s) => ['dersler', 'en', 'index'].includes(s))).toEqual([]);
    expect(slugs.filter((s) => !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(s))).toEqual([]);
  });

  it('ünite numaraları sıralı, her ünitenin konusu ve iki dilde adı var', () => {
    catalogUnits.forEach((u, i) => {
      expect(u.slug.startsWith(String(i + 1).padStart(2, '0') + '-')).toBe(true);
      expect(u.topics.length).toBeGreaterThan(0);
      expect(u.tr && u.en).toBeTruthy();
    });
    expect(catalogTopics.filter((t) => !t.tr || !t.en || STYLE.test(t.tr)).map((t) => t.slug)).toEqual([]);
  });

  it('yazılmış her konu katalogda', () => {
    expect(topics.filter((t) => !findTopic(t.slug)).map((t) => t.slug)).toEqual([]);
  });
});
