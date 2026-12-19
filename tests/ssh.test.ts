import { describe, expect, it } from 'vitest';
import { kriptoSceneTexts } from '../src/i18n/kripto-sahne.ts';
import { sshLabTexts } from '../src/i18n/ssh-deney.ts';
import { modPow } from '../src/lib/rsa.ts';
import { ALL_PARAMS, ATTACKER_FP, CLIENT_SESSION, frame, LESSON_STAGES, opened, outcomeOf, PASSWORD, SERVER_FP, SERVER_SESSION, signature, simulate, sshDef, USER_KEY, type Params } from '../src/lib/ssh.ts';
import { memTopicTests, num, readLesson } from './bellek-ortak.ts';

const UNIT = '18-guvenli-iletisim';
const COURSE = 'guvenlik';
memTopicTests({
  name: 'SSH',
  folder: 'ssh',
  unit: UNIT,
  course: COURSE,
  scene: kriptoSceneTexts,
  def: sshDef,
  texts: sshLabTexts,
  stages: LESSON_STAGES,
  params: ALL_PARAMS,
  steps: (p) => simulate(p).length,
  answers: {
    tr: ['parmak izlerini', 'Saldırganın anahtarı', 'başka bir oturuma', 'çalınıp başka yerde'],
    en: ['fingerprints of the keys', 'attacker key can be stored', 'another session', 'stolen password'],
  },
});

const P = (kayit: Params['kayit'], kimlik: Params['kimlik']): Params => ({ kayit, kimlik });

describe('SSH değerleri', () => {
  it('parmak izleri ve oturumlar farklı; imza istemcinin oturumunu verir', () => {
    expect(SERVER_FP).not.toBe(ATTACKER_FP);
    expect(CLIENT_SESSION).not.toBe(SERVER_SESSION);
    expect([CLIENT_SESSION, SERVER_SESSION, signature()]).toEqual([499, 867, 2512]);
    expect(opened()).toBe(CLIENT_SESSION);
    expect(modPow(signature(), USER_KEY.e, USER_KEY.n)).not.toBe(SERVER_SESSION);
  });

  it('kayıt varsa kimlik adımına gelinmez; yoksa parola çalınır, imza reddedilir', () => {
    expect(ALL_PARAMS.map(outcomeOf)).toEqual(['uyari', 'uyari', 'parola', 'red']);
    for (const p of [P('kayitli', 'parola'), P('kayitli', 'anahtar')]) expect(simulate(p).some((x) => x.kind === 'parola' || x.kind === 'imza')).toBe(false);
    const end = (p: Params) => frame({ id: 'x', show: 'calisma', p }, 1);
    expect(end(P('ilk', 'parola')).memory.rows[2]!.cells[1]!).toMatchObject({ text: PASSWORD, mark: 'trap' });
    expect(end(P('ilk', 'anahtar')).addr.mark).toBe('ok');
    expect(end(P('ilk', 'parola')).addr.mark).toBe('trap');
    expect(end(P('kayitli', 'anahtar')).addr.mark).toBe('ok');
    // Anahtar, anahtar değişiminin cevabıyla gelir; denetim kanaldan sonra, kimlikten önce.
    expect(simulate(P('kayitli', 'parola')).map((x) => x.kind)).toEqual(['baglan', 'kanal', 'anahtar', 'denetle']);
    expect(simulate(P('ilk', 'anahtar')).map((x) => x.kind)).toEqual(['baglan', 'kanal', 'anahtar', 'sor', 'imza', 'giris']);
  });

  it('adım metinleri ve çözümlü soru benzetimle uyumlu', () => {
    const { front } = readLesson('ssh', UNIT, COURSE);
    for (const lang of ['tr', 'en'] as const) {
      const a = front[lang].adimlar;
      expect(a.kurulum!.metin).toContain(SERVER_FP);
      expect(a.uyari!.metin).toContain(ATTACKER_FP);
      expect(a.ilk!.metin).toContain(PASSWORD);
      for (const x of [CLIENT_SESSION, signature(), SERVER_SESSION]) {
        expect(a.anahtar!.metin).toMatch(num(x));
        expect(front[lang].cozumluSoru.soru).toMatch(num(x));
      }
    }
  });
});
