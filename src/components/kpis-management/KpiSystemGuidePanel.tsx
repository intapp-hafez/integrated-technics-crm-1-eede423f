import {
  BookOpen,
  Calculator,
  CheckCircle2,
  ClipboardCheck,
  Layers,
  Scale,
  ShieldCheck,
  Sliders,
  Sparkles,
  Target,
  TrendingUp,
} from "lucide-react";

export function KpiSystemGuidePanel({ isAr }: { isAr: boolean }) {
  const steps = isAr
    ? [
        {
          num: "1",
          title: "ضبط الأوزان والأهداف",
          desc: "من تبويب (إعداد الأوزان)، حدد وزن كل محور للموظف (المبيعات، الإنتاجية، خط الصفقات، الحسابات الجديدة، التعلم) وتأكد أن المجموع = 100%.",
          icon: Sliders,
          tone: "text-orange-600 bg-orange-500/10",
        },
        {
          num: "2",
          title: "إنشاء مكتبة المؤشرات",
          desc: "أضف المؤشرات القياسية أو المخصصة: الفئة، فترة التقييم (Q1–Q4, H1–H2, شهري، أسبوعي)، نوع القيمة (عدد، نسبة، مقياس 1–5)، والاتجاه (الأعلى أفضل أو الأقل أفضل).",
          icon: Layers,
          tone: "text-blue-600 bg-blue-500/10",
        },
        {
          num: "3",
          title: "فتح الفترات وتعيين المؤشرات",
          desc: "من تبويب (الفترات والتعيين)، أنشئ دورة تقييم مفتوحة وعيّن المؤشرات لكل موظف مبيعات.",
          icon: Target,
          tone: "text-purple-600 bg-purple-500/10",
        },
        {
          num: "4",
          title: "تقييم المدير وإرسال المراجعة",
          desc: "يقوم مدير المبيعات بإدخال القيم الفعلية (أو مزامنة المؤشرات المشتقة تلقائياً من الـ CRM) وإرسال التقييم للمراجعة.",
          icon: ClipboardCheck,
          tone: "text-amber-600 bg-amber-500/10",
        },
        {
          num: "5",
          title: "اعتماد الإدارة والتقييم النهائي",
          desc: "يراجع الأدمن التقييم في تبويب (الاعتمادات) للموافقة أو طلب التعديل، ثم يعتمد التقييم القيادي (1/5 إلى 5/5) في بطاقة الأداء.",
          icon: ShieldCheck,
          tone: "text-emerald-600 bg-emerald-500/10",
        },
      ]
    : [
        {
          num: "1",
          title: "Configure Weights & Targets",
          desc: "In Setup & Weights, assign each employee's pillar weights (Sales, Productivity, Pipeline, New Accounts, Learning) totaling 100%.",
          icon: Sliders,
          tone: "text-orange-600 bg-orange-500/10",
        },
        {
          num: "2",
          title: "Build Metrics Library",
          desc: "Define standard CRM or custom metrics: category, evaluation period (Q1–Q4, H1–H2, Monthly, Weekly), value type (Count, %, 1–5 Scale), direction, target, and weight.",
          icon: Layers,
          tone: "text-blue-600 bg-blue-500/10",
        },
        {
          num: "3",
          title: "Open Periods & Assign",
          desc: "In Periods & Assignment, create an open evaluation cycle and assign the relevant metrics to each sales representative.",
          icon: Target,
          tone: "text-purple-600 bg-purple-500/10",
        },
        {
          num: "4",
          title: "Manager Evaluation & Submit",
          desc: "Sales Managers enter actuals (or pull CRM-derived metrics automatically) and submit the evaluation for Admin review.",
          icon: ClipboardCheck,
          tone: "text-amber-600 bg-amber-500/10",
        },
        {
          num: "5",
          title: "Admin Approval & Final Rating",
          desc: "Admins review submissions in Approvals (Approve, Request Changes, or Reject) and finalize the 1/5–5/5 Director rating in Scorecard & Evaluations.",
          icon: ShieldCheck,
          tone: "text-emerald-600 bg-emerald-500/10",
        },
      ];

  const classifications = [
    {
      band: "90% – 100%+",
      labelEn: "Excellent",
      labelAr: "ممتاز",
      badge: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
    },
    {
      band: "80% – 89%",
      labelEn: "Very Good",
      labelAr: "جيد جداً",
      badge: "bg-teal-500/15 text-teal-700 dark:text-teal-400",
    },
    {
      band: "70% – 79%",
      labelEn: "Good",
      labelAr: "جيد",
      badge: "bg-sky-500/15 text-sky-700 dark:text-sky-400",
    },
    {
      band: "60% – 69%",
      labelEn: "Needs Improvement",
      labelAr: "يحتاج تحسين",
      badge: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
    },
    {
      band: "< 60%",
      labelEn: "Unsatisfactory",
      labelAr: "غير مرضٍ",
      badge: "bg-rose-500/15 text-rose-700 dark:text-rose-400",
    },
  ];

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Intro Banner */}
      <div className="rounded-2xl border border-orange-500/25 bg-gradient-to-br from-orange-500/10 via-amber-500/5 to-card p-6 shadow-sm">
        <div className="flex flex-wrap items-start gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-orange-500 to-amber-500 text-white shadow-md">
            <BookOpen className="h-6 w-6" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-lg font-extrabold text-foreground">
              {isAr
                ? "دليل استخدام نظام مؤشرات الأداء وطريقة الحساب"
                : "KPI System Guide — How to Use & How Scores Are Measured"}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              {isAr
                ? "شرح كامل لدورة حياة التقييم من إعداد الأوزان والمؤشرات، حتى الحساب الموزون للنتائج واعتماد الإدارة."
                : "Complete operational reference covering the end-to-end evaluation workflow, normalization formulas, weighted scoring, and approval lifecycle."}
            </p>
          </div>
        </div>
      </div>

      {/* 5-Step Workflow */}
      <div className="rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)]">
        <div className="mb-4 flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-orange-500" />
          <h3 className="font-display text-sm font-bold uppercase tracking-wider text-foreground">
            {isAr ? "خطوات العمل (من الإعداد للاعتماد)" : "End-to-End Workflow"}
          </h3>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-5">
          {steps.map((s) => {
            const Icon = s.icon;
            return (
              <div
                key={s.num}
                className="flex flex-col justify-between rounded-xl border border-border bg-background/60 p-4 transition hover:border-orange-500/40"
              >
                <div>
                  <div className="mb-3 flex items-center justify-between">
                    <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${s.tone}`}>
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="font-mono text-xs font-extrabold text-muted-foreground">
                      0{s.num}
                    </span>
                  </div>
                  <div className="text-xs font-bold text-foreground">{s.title}</div>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">
                    {s.desc}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Scoring Formulas */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)]">
          <div className="mb-4 flex items-center gap-2">
            <Calculator className="h-4 w-4 text-blue-600" />
            <h3 className="font-display text-sm font-bold uppercase tracking-wider text-foreground">
              {isAr ? "معادلات قياس المؤشرات" : "How Each Metric Is Measured"}
            </h3>
          </div>
          <div className="space-y-3 text-xs">
            <div className="rounded-xl border border-border bg-secondary/20 p-3.5">
              <div className="font-bold text-foreground">
                {isAr ? "1. مؤشرات العدد والنسبة المئوية (Target Ratio)" : "1. Count & Percentage Metrics (Target Ratio)"}
              </div>
              <div className="mt-1.5 space-y-1 text-[11px] text-muted-foreground">
                <div>
                  • <strong className="text-foreground">{isAr ? "الأعلى أفضل:" : "Higher is better:"}</strong>{" "}
                  <code className="rounded bg-background px-1.5 py-0.5 font-mono text-[10px]">
                    (Actual / Target) × 100
                  </code>
                </div>
                <div>
                  • <strong className="text-foreground">{isAr ? "الأقل أفضل:" : "Lower is better:"}</strong>{" "}
                  <code className="rounded bg-background px-1.5 py-0.5 font-mono text-[10px]">
                    (Target / Actual) × 100
                  </code>{" "}
                  {isAr ? "(إذا كانت النتيجة الفعلية 0 والهدف > 0 يحصل على الحد الأقصى)" : "(if Actual = 0 and Target > 0, receives max cap)"}
                </div>
                <div>
                  • {isAr
                    ? "يتم تقييد النتيجة بين 0% و 100% (أو الحد الأقصى المسموح للتفوق إن تم تفعيله)."
                    : "Bounded between 0% and 100% (or the overachievement cap if enabled on the metric)."}
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-border bg-secondary/20 p-3.5">
              <div className="font-bold text-foreground">
                {isAr ? "2. مؤشرات المقياس (1–5 أو نطاق مخصص)" : "2. Scale Metrics (1–5 or Custom Min–Max)"}
              </div>
              <div className="mt-1.5 space-y-1 text-[11px] text-muted-foreground">
                <div>
                  • <strong className="text-foreground">{isAr ? "الأعلى أفضل:" : "Higher is better:"}</strong>{" "}
                  <code className="rounded bg-background px-1.5 py-0.5 font-mono text-[10px]">
                    ((Actual - Min) / (Max - Min)) × 100
                  </code>
                </div>
                <div>
                  • <strong className="text-foreground">{isAr ? "الأقل أفضل:" : "Lower is better:"}</strong>{" "}
                  <code className="rounded bg-background px-1.5 py-0.5 font-mono text-[10px]">
                    ((Max - Actual) / (Max - Min)) × 100
                  </code>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-border bg-secondary/20 p-3.5">
              <div className="font-bold text-foreground">
                {isAr ? "3. الدرجة الإجمالية الموزونة (Weighted Overall Score)" : "3. Weighted Overall Score"}
              </div>
              <div className="mt-1.5 space-y-1 text-[11px] text-muted-foreground">
                <div>
                  <code className="rounded bg-background px-1.5 py-0.5 font-mono text-[10px]">
                    Overall = Σ(Normalized Score × Weight) / Σ(Weight)
                  </code>
                </div>
                <div>
                  • {isAr
                    ? "يتم استبعاد المؤشرات المحددة كـ (غير منطبق N/A) من البسط والمقام تلقائياً."
                    : "Items marked N/A are automatically excluded from both numerator and denominator."}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Classification & Governance */}
        <div className="space-y-6">
          <div className="rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)]">
            <div className="mb-4 flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-emerald-600" />
              <h3 className="font-display text-sm font-bold uppercase tracking-wider text-foreground">
                {isAr ? "تصنيف النتائج ومقياس التقييم" : "Score Classification Bands"}
              </h3>
            </div>
            <div className="space-y-2">
              {classifications.map((c) => (
                <div
                  key={c.band}
                  className="flex items-center justify-between rounded-xl border border-border bg-background/60 px-4 py-2.5 text-xs"
                >
                  <span className="font-mono font-bold text-foreground">{c.band}</span>
                  <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${c.badge}`}>
                    {isAr ? c.labelAr : c.labelEn}
                  </span>
                </div>
              ))}
            </div>
            <p className="mt-3 text-[11px] text-muted-foreground">
              {isAr
                ? "ملاحظة: في تبويب (بطاقة الأداء)، يمكن للأدمن تعديل نطاقات النسب المئوية الظاهرة على بطاقات التقييم (1/5 إلى 5/5) مباشرة بالضغط على أيقونة القلم."
                : "Tip: In Scorecard & Evaluations, Admins can click the pencil icon on any 1/5–5/5 rating card to customize its displayed percentage range."}
            </p>
          </div>

          <div className="rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)]">
            <div className="mb-3 flex items-center gap-2">
              <Scale className="h-4 w-4 text-purple-600" />
              <h3 className="font-display text-sm font-bold uppercase tracking-wider text-foreground">
                {isAr ? "حالات دورة الاعتماد" : "Approval Lifecycle Statuses"}
              </h3>
            </div>
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              {[
                { en: "Draft / Not Started", ar: "مسودة / لم يبدأ", icon: ClockIconFallback },
                { en: "Pending Review", ar: "بانتظار المراجعة", icon: ClipboardCheck },
                { en: "Changes Requested", ar: "مطلوب تعديل", icon: Layers },
                { en: "Approved", ar: "معتمد نهائياً", icon: CheckCircle2 },
              ].map((st) => (
                <div
                  key={st.en}
                  className="flex items-center gap-2 rounded-lg border border-border bg-secondary/20 px-3 py-2 font-semibold text-foreground"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-orange-500" />
                  <span>{isAr ? st.ar : st.en}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

const ClockIconFallback = ClipboardCheck;
