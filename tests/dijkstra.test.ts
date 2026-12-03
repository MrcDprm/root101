import { resolveStates } from '@root101/cekirdek';
import { describe, expect, it } from 'vitest';
import { tableOf } from '../src/lib/ag.ts';
import {
  connected,
  DEFAULT_COSTS,
  dijkstra,
  dijkstraTimeline,
  formatGraph,
  LINKS,
  neighbours,
  NODES,
  parseGraph,
  pathTo,
  type Graph,
  type Node,
} from '../src/lib/hesap/dijkstra.ts';

const kurose: Graph = { source: 'u', costs: DEFAULT_COSTS };

// Bağımsız denetim: kaynaktan her düğüme giden bütün basit yolları tek tek dener, en ucuzunu bulur.
function bruteForce(g: Graph): Record<Node, number> {
  const best = Object.fromEntries(NODES.map((n) => [n, Infinity])) as Record<Node, number>;
  const walk = (n: Node, cost: number, seen: Set<Node>) => {
    best[n] = Math.min(best[n], cost);
    for (const nb of neighbours(g, n)) if (!seen.has(nb.node)) walk(nb.node, cost + nb.cost, new Set([...seen, nb.node]));
  };
  walk(g.source, 0, new Set([g.source]));
  return best;
}

// Tekrarlanabilir rastgele sayılar.
function random(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
}

describe('dijkstra', () => {
  it('Kurose ve Ross 5.2.1 grafında u kaynaklı en kısa yollar', () => {
    const last = dijkstra(kurose).rounds.at(-1);
    expect(last?.D).toEqual({ u: 0, v: 2, w: 3, x: 1, y: 2, z: 4 });
    expect(last?.p).toEqual({ u: null, v: 'u', w: 'y', x: 'u', y: 'x', z: 'y' });
    expect(pathTo(last?.p ?? ({} as never), 'z')).toEqual(['u', 'x', 'y', 'z']);
  });

  it('düğümleri artan mesafe sırasıyla seçer; eşitlikte alfabetik sıra', () => {
    expect(dijkstra(kurose).rounds.map((r) => r.chosen)).toEqual(['x', 'v', 'y', 'w', 'z']);
  });

  it('rastgele 300 grafta, bazı bağlantılar kopukken de, her kaynak için kaba kuvvetle aynı sonucu verir', () => {
    const rnd = random(42);
    let tested = 0;
    for (let k = 0; k < 300; k++) {
      // Bağlantıların beşte biri kopuk; ağı bölen grafikler girdi olarak kabul edilmediği için atlanır.
      const costs = Object.fromEntries(LINKS.map((l) => [l, rnd() < 0.2 ? null : 1 + Math.floor(rnd() * 20)])) as Graph['costs'];
      if (!connected({ source: 'u', costs })) continue;
      tested++;
      for (const source of NODES) {
        const g = { source, costs };
        const last = dijkstra(g).rounds.at(-1);
        expect(last?.D).toEqual(bruteForce(g));
        // Seçilen önceki düğümlerden kurulan yolun maliyeti de D ile aynı olmalı.
        for (const n of NODES) {
          const path = pathTo(last?.p ?? ({} as never), n);
          const cost = path.slice(1).reduce((sum, m, i) => sum + (neighbours(g, path[i] as Node).find((x) => x.node === m)?.cost ?? NaN), 0);
          expect(cost).toBe(last?.D[n]);
        }
      }
    }
    expect(tested).toBeGreaterThan(200);
  });
});

describe('dijkstraTimeline', () => {
  const states = resolveStates(dijkstraTimeline(kurose));

  it('başlangıç, beş tur ve ağaç adımı üretir', () => {
    const ids = dijkstraTimeline(kurose).steps.map((s) => s.id);
    expect(ids[0]).toBe('baslangic');
    expect(ids.slice(1, 6).every((id) => /^(tur|sabit)-\d$/.test(id))).toBe(true);
    expect(ids.at(-1)).toBe('agac');
  });

  it('tablo kitaptaki biçimde dolar, N kümesine giren düğümün sütunu boşalır', () => {
    const table = tableOf(states.at(-1) ?? {});
    expect(table?.header).toEqual(['#', "N'", 'D(v),p(v)', 'D(w),p(w)', 'D(x),p(x)', 'D(y),p(y)', 'D(z),p(z)']);
    expect(table?.rows[0]).toEqual(['0', 'u', '2,u', '5,u', '1,u', '∞', '∞']);
    expect(table?.rows[1]).toEqual(['1', 'ux', '2,u', '4,x', '', '2,x', '∞']);
    expect(table?.rows.at(-1)).toEqual(['5', 'uxvywz', '', '', '', '', '']);
  });

  it('son adımda en kısa yol ağacının bağlantıları mavi', () => {
    const last = states.at(-1) ?? {};
    const tree = Object.values(last).filter((e) => e.kind === 'link' && e.state === 'tree').map((e) => e.cable);
    expect(tree.sort()).toEqual(['link-ux', 'link-uv', 'link-wy', 'link-xy', 'link-yz'].sort());
    expect(last.degerler?.yol).toBe('u → x → y → z');
  });
});

describe('parseGraph', () => {
  it('biçimlendirilmiş girdiyi geri okur', () => {
    expect(parseGraph(formatGraph(kurose))).toEqual({ ok: true, value: kurose });
  });

  it('hatalı girdiyi türüyle reddeder', () => {
    const text = formatGraph(kurose);
    expect(parseGraph('')).toEqual({ ok: false, error: 'format' });
    expect(parseGraph(text.replace('kaynak=u', 'kaynak=q'))).toEqual({ ok: false, error: 'source' });
    expect(parseGraph(text.replace('uv=2', 'uv=0'))).toEqual({ ok: false, error: 'cost' });
    expect(parseGraph(text.replace('uv=2', 'uv=100'))).toEqual({ ok: false, error: 'cost' });
    expect(parseGraph(text.replace('uv=2', 'uv=-3'))).toEqual({ ok: false, error: 'cost' });
    expect(parseGraph(text.replace('uv=2,', ''))).toEqual({ ok: false, error: 'format' });
    expect(parseGraph(text.replace('uv=2', 'ab=2'))).toEqual({ ok: false, error: 'format' });
  });

  it('boş ya da - yazılan maliyet kopuk bağlantıdır, biçimlendirince - olur', () => {
    const text = formatGraph(kurose);
    const cut = { ...kurose, costs: { ...DEFAULT_COSTS, uv: null } };
    expect(parseGraph(text.replace('uv=2', 'uv='))).toEqual({ ok: true, value: cut });
    expect(parseGraph(text.replace('uv=2', 'uv=-'))).toEqual({ ok: true, value: cut });
    expect(formatGraph(cut)).toBe(text.replace('uv=2', 'uv=-'));
  });

  it("kopuk bağlantılar bir router'ı ağdan ayırırsa girdi geçersizdir", () => {
    // z yalnızca w ve y'ye bağlıdır; ikisi de koparsa z'ye yol kalmaz.
    const text = formatGraph(kurose).replace('wz=5', 'wz=-').replace('yz=2', 'yz=-');
    expect(parseGraph(text)).toEqual({ ok: false, error: 'kopuk' });
    expect(parseGraph(formatGraph(kurose).replace('wz=5', 'wz=-')).ok).toBe(true);
  });
});
