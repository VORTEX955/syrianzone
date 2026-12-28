import { z } from 'zod';
import { placements, sizes, stories } from './catalog.ts';
import { briefSchema } from './schema.ts';

const probes: Record<Exclude<keyof typeof stories, 'marketing' | 'showcase'>, string> = {
  tutorial: 'شو الخطوات اللي لازم المشاهد يقدر يكررها؟ وأي جهاز وحالة بداية ونتيجة؟',
  science: 'شو السؤال والمصدر والتاريخ والوحدة وحدود الاستنتاج؟',
  community: 'مين صاحب القصة وشو وافق نعرض من تجربته؟',
  explainer: 'شو المفهوم الصعب وشو المثال اللي بيقرّبه؟',
  documentary: 'مين الشخصيات وشو المادة الأصلية المتاحة وتسلسل الأحداث؟',
  event: 'شو لحظة الكشف وعلامة دخول المتحدث أو نهاية العرض؟',
  announcement: 'مين بيتأثر بالتغيير؟ من أي تاريخ؟ شو المصدر؟',
  loop: 'من وين ممكن يدخل المشاهد على الحلقة وكيف رح نوصل آخرها بأولها؟',
  custom: 'شو بنية المقطع المميزة وشو القواعد اللي لازم نتبعها؟',
};

export function intake(value: unknown, delegated = false) {
  const b = z.record(z.string(), z.unknown()).parse(value);
  const answers = z.record(z.string(), z.unknown()).safeParse(b.diagnosis).data ?? {};
  const pending: { group: string; field: string; ask: string }[] = [];
  const ask = (group: string, field: string, prompt: string, answer: unknown = answers[field]) => {
    if (typeof answer !== 'string' || !answer.trim()) pending.push({ group, field, ask: prompt });
  };
  const story = typeof b.story === 'string' && Object.hasOwn(stories, b.story) ? b.story as keyof typeof stories : undefined;
  ask('الهدف', 'subject', 'شو الموضوع أو الفكرة؟ وليش بدنا نحكي عنها هلأ؟', b.subject);
  ask('الهدف', 'objective', 'شو لازم يتغيّر عند المشاهد بعد المقطع؟ كيف منعرف إنّه نجح؟', b.objective);
  ask('الهدف', 'audience', 'لمين تحديداً؟ شو بيعرفوا وشو مشكلتهم أو دافعهم؟', b.audience);
  ask('الهدف', 'story', 'شرح، حملة، إطلاق، قصة، علم، وثائقي، إعلان عام، فعالية، حلقة عرض أو قالب خاص؟', story);
  const targets = Array.isArray(b.placements) ? b.placements : [];
  if (!targets.length || targets.some((target) => !target || !Object.hasOwn(placements, target.id))) {
    ask('العرض', 'placements', 'وين رح ينعرض؟ حدّد المنصة والموضع أو القاعة أو الشاشة أو التطبيق وأي نسخ إضافية.', '');
  }
  const discovery = pending.length;
  const motionLed = story === 'marketing' || story === 'showcase';

  if (story && !motionLed) {
    ask('الهدف', 'proof', probes[story]);
    ask('الإخراج', 'style', 'كيف بدك يطلع المقطع؟ مثلاً واجهات متحركة، تصوير، خرائط، أو نص متحرك.');
  }
  if (story === 'marketing') ask('الهدف', 'cta', 'شو الخطوة الواحدة اللي بدنا ياها من المشاهد؟', b.cta);
  if (story === 'science') {
    ask('المحتوى', 'evidence', 'شو المصادر اللي رح نعتمد عليها؟', Array.isArray(b.evidence) && b.evidence.length ? 'resolved' : '');
    ask('المحتوى', 'limitations', 'شو حدود البيانات أو شو الاستنتاجات اللي لازم نتجنبها؟', Array.isArray(b.limitations) && b.limitations.length ? 'resolved' : '');
  }
  for (const p of targets) {
    if (!p || !Object.hasOwn(placements, p.id)) continue;
    const id = p.id as keyof typeof placements;
    const preset = placements[id];
    ask('العرض', id + '.distribution', id + ' — نشر عادي، مدفوع أو داخلي؟', p.distribution);
    if (!p.dimensions && !p.format) ask('العرض', id + '.size', id + ' — منثبت ' + sizes[preset.format].join('×') + ' أو بدك نسبة ودقة مخصصة؟', '');
    if (['led-wall','conference','broadcast','custom','kiosk'].includes(id)) ask('العرض', id + '.spec', 'شو مواصفات التشغيل ومسافة المشاهدة ومناطق الحجب والتكرار لـ ' + id + '؟');
  }
  ask('العرض', 'duration', 'قديش المدة لكل نسخة؟ في حد صارم أو توقيت مرتبط بحدث؟');
  ask('العرض', 'context', 'كيف رح ينشاف؟ هاتف بلا صوت، قاعة، تدريب، مشاهدة متكررة؟ شو قيود الملف والإطارات؟');
  if (!motionLed) {
    ask('الإخراج', 'tone', 'شو الإحساس ونبرة الحكي؟ قريب وعفوي، رسمي، مشوّق، هادئ، أو غيره؟');
    ask('الإخراج', 'references', 'في مثال بتحبه أو بدك نتجنّبه؟ شو بالتحديد بالألوان والتكوين والحركة؟');
    ask('الإخراج', 'motion', 'كيف بدك الإيقاع وحركة الكاميرا والانتقالات؟ شو اللحظة الأهم؟');
  }
  ask('الإخراج', 'identity', 'كيف بتظهر هوية المساحة؟ في شعار شريك، توقيع، مقدمة أو نهاية مطلوبة؟');
  ask('المحتوى', 'materials', 'في ملفات جاهزة أو مواد لازم نستخدمها؟ وين موجودة؟');
  ask('المحتوى', 'copy', 'شو النصوص والحقائق الإلزامية والممنوعات؟ مين بيوثّق الادعاءات؟');
  ask('المحتوى', 'languagePlan', 'شو اللغة واللهجة؟ ترجمة مدمجة أو منفصلة؟ في نسخ بلغات ثانية؟');
  const editorial = pending.length;

  ask('الصوت', 'voice', 'التعليق الصوتي جاهز؟ وين الملف إذا جاهز؟ أو بدنا نشتغل بلا تعليق؟', b.voice);
  if (b.voice === 'record' && answers.writeVoice !== 'yes' && answers.writeVoice !== 'no') {
    ask('الصوت', 'writeVoice', 'بدّك أكتب لك سكربت صوتي؟ نعم أو لا؟', '');
  }
  if (b.voice === 'provided') ask('الصوت', 'recording', 'وين مسار التسجيل أو فيك ترفقه؟');
  if (answers.writeVoice === 'yes') ask('الصوت', 'performance', 'شو شخصية الصوت وطريقة الأداء؟ نص نظيف أو مع توجيهات لأداة محددة؟');
  const music = z.enum(['none', 'provided', 'select']).safeParse(answers.music).data ??
    (answers.music === undefined && typeof answers.musicFile === 'string' && answers.musicFile.trim() ? 'provided' : undefined);
  if (!music && (story === 'marketing' || answers.music !== undefined || !answers.sound)) {
    ask('الصوت', 'music', 'شو بدك للموسيقى والإيقاع؟ منختار للمقطع، عندك تراك جاهز، أو بدك توزيع بلا موسيقى؟', '');
  }
  if (music === 'provided') ask('الصوت', 'musicFile', 'وين الملف الموسيقي أو فيك ترفقه؟');
  if (music === 'select' && !delegated && !b.fullProductionRequest) {
    ask('الصوت', 'musicDirection', 'شو بدك الموسيقى تضيف للمشهد؟ في طابع أو كلمات أو أصوات معينة بدك نراعيها، أو بتترك الاختيار إلنا؟');
  }
  ask('الصوت', 'sound', 'شو الأصوات الطبيعية أو المؤثرات اللي بدها تضل مسموعة؟ وفي لحظات بتفضّلها هادية أو صامتة؟');
  const sound = pending.length;
  ask('التسليم', 'rights', 'شو حقوق المواد وموافقات الأشخاص؟ في معلومات لازم نخفيها؟');
  ask('التسليم', 'deliverables', 'شو المطلوب تسليمه ومتى؟ غلاف، ملفات ترجمة، نسخ مختصرة، ملفات مصدر؟');
  if (!delegated && !b.fullProductionRequest) ask('التسليم', 'review', 'مين بيعتمد المراحل؟ في قيود وقت أو ميزانية أو أدوات؟');
  const phase = discovery ? 'discovery' : editorial ? 'editorial' : sound ? 'sound' : pending.length ? 'delivery' : 'complete';
  const questions = pending.slice(0, Math.min(6, discovery || editorial || sound || pending.length));
  const parsed = briefSchema.safeParse(value);
  return {
    phase,
    story: story ?? null,
    next: questions[0]?.group ?? (parsed.success ? 'Present the concept' : 'Resolve invalid fields'),
    editorialDirection: motionLed ? {
      guide: '.agents/skills/syrian-space-video-production/references/direction.md',
      action: 'Investigate the subject for a verifiable change the audience cares about. Research relevant motion techniques, select the proof and choreograph one original direction. Honor any creative preferences already supplied.',
    } : undefined,
    questions, pending,
    issues: parsed.success ? [] : parsed.error.issues.map(({ path, message }) => ({ path, message })),
  };
}
