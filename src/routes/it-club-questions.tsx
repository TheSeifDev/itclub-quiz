import { useCallback, useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, LayoutGrid, ListOrdered } from "lucide-react";
import { Header, Footer } from "@/components/quiz/shared";
import { pageHead } from "@/lib/quiz-queries";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/it-club-questions")({
  head: () =>
    pageHead("IT Club Questions", "The IT Club question bank: fifteen challenge questions."),
  component: ItClubQuestionsPage,
});

const QUESTIONS = [
  "إيه الفرق بين لغة البرمجة والـ Programming Framework؟",
  "أنهي بروتوكول مسؤول عن تأمين الاتصال بين المتصفح والمواقع؟",
  "لو عندك بيانات عايز تخزنها وتقدر تبحث فيها بسهولة، هتستخدم إيه؟",
  "إيه وظيفة الـ RAM في الكمبيوتر؟",
  "أنهي من دول يعتبر مثال على Cyber Attack؟",
  "إيه الفرق بين الـ Internship والـ Full-time Job؟",
  "ليه مهم إن الشخص يكون عنده Soft Skills بجانب الـ Technical Skills؟",
  "إيه الهدف من وجود شركات مختلفة في إيفنت زي FORSA؟",
  "لو شخص عايز يقدم على فرصة تدريب في شركة، إيه أهم حاجة المفروض تكون جاهزة معاه؟",
  "إيه الفرق بين الـ CV والـ Portfolio؟",
  "إيه الفرق بين الـ Frontend والـ Backend في تطوير المواقع؟",
  "إيه وظيفة الـ DNS عند الدخول على موقع إلكتروني؟",
  "لو جهازك اتصاب ببرنامج ضار بيقفل ملفاتك ويطلب فلوس مقابل فتحها، اسم الهجوم ده إيه؟",
  "إيه أهمية الـ Networking للطلاب وحديثي التخرج في سوق العمل؟",
  "لو شركة طلبت من المتقدم يشرح مشروع اشتغل عليه قبل كده، إيه أفضل حاجة يقدر يعرضها علشان يثبت مهاراته؟",
] as const;

type ViewMode = "single" | "all";

const isTypingTarget = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT" ||
    target.isContentEditable);

function ItClubQuestionsPage() {
  const total = QUESTIONS.length;
  const [mode, setMode] = useState<ViewMode>("single");
  const [index, setIndex] = useState(0);

  const goPrev = useCallback(() => setIndex((i) => Math.max(0, i - 1)), []);
  const goNext = useCallback(() => setIndex((i) => Math.min(total - 1, i + 1)), [total]);

  useEffect(() => {
    if (mode !== "single") return;
    const onKey = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target)) return;
      if (event.key === "ArrowRight") {
        event.preventDefault();
        goNext();
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        goPrev();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode, goNext, goPrev]);

  const current = QUESTIONS[index] ?? QUESTIONS[0];

  return (
    <div className="event-shell page-enter">
      <Header />
      <main className="mx-auto max-w-3xl py-10 sm:py-16">
        <div className="eyebrow text-primary">IT CLUB / QUESTION BANK</div>
        <h1 className="display mt-3 text-3xl font-semibold sm:text-4xl">The IT Club Questions</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          خمسة عشر سؤالًا من أسئلة الحدث — للقراءة فقط، من غير إجابات أو اختيارات.
        </p>

        <div className="mt-8 flex flex-wrap gap-2" role="tablist" aria-label="Questions view">
          <Button
            type="button"
            role="tab"
            aria-selected={mode === "single"}
            variant={mode === "single" ? "default" : "outline"}
            onClick={() => setMode("single")}
          >
            <ListOrdered />
            سؤال بسؤال
          </Button>
          <Button
            type="button"
            role="tab"
            aria-selected={mode === "all"}
            variant={mode === "all" ? "default" : "outline"}
            onClick={() => setMode("all")}
          >
            <LayoutGrid />
            كل الأسئلة
          </Button>
        </div>

        {mode === "single" ? (
          <section className="mt-6" aria-live="polite">
            <div className="side-section flex min-h-60 flex-col justify-between gap-8">
              <div>
                <div className="flex items-center justify-between gap-4">
                  <span className="eyebrow text-primary">
                    Question {index + 1} / {total}
                  </span>
                  <span className="metric text-muted-foreground">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                </div>
                <p dir="auto" className="mt-6 text-2xl leading-relaxed font-semibold sm:text-3xl">
                  {current}
                </p>
              </div>
              <div className="flex items-center justify-between gap-3">
                <Button type="button" variant="outline" onClick={goPrev} disabled={index === 0}>
                  <ArrowLeft />
                  Previous
                </Button>
                <span className="hidden text-xs text-muted-foreground sm:block">
                  استخدم ← → للتنقل
                </span>
                <Button
                  type="button"
                  variant="outline"
                  onClick={goNext}
                  disabled={index === total - 1}
                >
                  Next
                  <ArrowRight />
                </Button>
              </div>
            </div>

            <div className="mt-4 flex gap-1.5">
              {QUESTIONS.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setIndex(i)}
                  aria-label={`Go to question ${i + 1}`}
                  aria-current={i === index}
                  className={[
                    "h-1.5 flex-1 rounded-full transition-colors",
                    i === index ? "bg-primary" : "bg-secondary hover:bg-primary/40",
                  ].join(" ")}
                />
              ))}
            </div>
          </section>
        ) : (
          <section className="mt-6 grid gap-3">
            {QUESTIONS.map((question, i) => (
              <div key={question} className="side-section flex items-start gap-4">
                <span className="option-letter shrink-0 text-primary">{i + 1}</span>
                <p dir="auto" className="text-base leading-relaxed sm:text-lg">
                  {question}
                </p>
              </div>
            ))}
          </section>
        )}
      </main>
      <Footer />
    </div>
  );
}
