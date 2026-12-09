import { MarkdownBody } from "./MarkdownBody";
import { RecipePhotos } from "./RecipePhotos";
import { useEffect, useRef, useState } from "react";
import { FoodDialog } from "./FoodDialog";
import type { PrivateRecipe } from "../foodTypes";

function formatClock(totalSeconds: number) {
  const s = Math.max(0, Math.ceil(totalSeconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

function playChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    [523.25, 659.25, 783.99].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.14, ctx.currentTime + i * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.16 + 0.55);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + i * 0.16);
      osc.stop(ctx.currentTime + i * 0.16 + 0.6);
      if (i === 2) osc.onended = () => { void ctx.close(); };
    });
  } catch {
    // Ignore audio context blocks.
  }
}

export function CookingMode({
  recipe,
  initialStep,
  onClose,
  onFinish,
}: {
  recipe: PrivateRecipe;
  initialStep: number;
  onClose: () => void;
  onFinish: (message: string) => void;
}) {
  const steps = recipe.steps;
  const safeInitial = Math.max(0, Math.min(Math.max(0, steps.length - 1), initialStep));
  const [stepIdx, setStepIdx] = useState(safeInitial);
  const currentStep = steps[stepIdx];
  const initialStepDuration = currentStep?.durationOptions?.[0]?.seconds ?? currentStep?.durationSeconds ?? 0;

  const [selectedDuration, setSelectedDuration] = useState(initialStepDuration);
  const [remainingSec, setRemainingSec] = useState(initialStepDuration);
  const [running, setRunning] = useState(false);
  const [timerFinished, setTimerFinished] = useState(false);
  const [activeReminder, setActiveReminder] = useState<string>();
  const [methodChoices, setMethodChoices] = useState<Record<number, "primary" | "alternative">>({});
  const targetEndRef = useRef<number | null>(null);
  const firedRemindersRef = useRef<Set<number>>(new Set());

  useEffect(() => {
    if (!running) return;
    const tick = () => {
      if (targetEndRef.current === null) return;
      const msLeft = targetEndRef.current - Date.now();
      const elapsed = selectedDuration - msLeft / 1000;
      for (const reminder of currentStep?.reminders ?? []) {
        if (elapsed >= reminder.atSeconds && !firedRemindersRef.current.has(reminder.atSeconds)) {
          firedRemindersRef.current.add(reminder.atSeconds);
          setActiveReminder(reminder.text);
          playChime();
        }
      }
      if (msLeft <= 0) {
        targetEndRef.current = null;
        setRemainingSec(0);
        setRunning(false);
        setTimerFinished(true);
        playChime();
        return;
      }
      setRemainingSec(Math.ceil(msLeft / 1000));
    };
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [running, selectedDuration, currentStep]);

  if (!steps.length) return null;

  const pct = Math.round(((stepIdx + 1) / steps.length) * 100);
  const photos = currentStep.photos ?? (currentStep.image ? [{ src: currentStep.image, caption: currentStep.caption }] : []);
  const chosenMethod = methodChoices[stepIdx] ?? "primary";
  const showingAlternative = Boolean(currentStep.alternative && chosenMethod === "alternative");
  const displayedBody = showingAlternative && currentStep.alternative ? currentStep.alternative.text : currentStep.text;
  const durationOptions = currentStep.durationOptions ?? [];
  const nextReminder = currentStep.reminders?.find(r => !firedRemindersRef.current.has(r.atSeconds));

  function toggleTimer() {
    if (running) {
      if (targetEndRef.current !== null) {
        setRemainingSec(Math.max(0, (targetEndRef.current - Date.now()) / 1000));
      }
      targetEndRef.current = null;
      setRunning(false);
      return;
    }
    if (remainingSec <= 0) return;
    targetEndRef.current = Date.now() + remainingSec * 1000;
    setRunning(true);
  }

  function addSeconds(delta: number) {
    setTimerFinished(false);
    const end = targetEndRef.current;
    if (end !== null) {
      targetEndRef.current = end + delta * 1000;
      setRemainingSec(Math.max(0, (targetEndRef.current - Date.now()) / 1000));
    } else {
      setRemainingSec(previous => previous + delta);
    }
  }

  function resetTimer(duration = selectedDuration) {
    setTimerFinished(false);
    setActiveReminder(undefined);
    firedRemindersRef.current.clear();
    targetEndRef.current = null;
    setRunning(false);
    setSelectedDuration(duration);
    setRemainingSec(duration);
  }

  function moveStep(delta: number) {
    const next = stepIdx + delta;
    if (next >= steps.length) {
      onClose();
      onFinish("所有步骤已完成。");
      return;
    }
    if (next >= 0) {
      const nextDuration = steps[next].durationOptions?.[0]?.seconds ?? steps[next].durationSeconds ?? 0;
      resetTimer(nextDuration);
      setStepIdx(next);
    }
  }

  return (
    <FoodDialog titleId="al-cook-title" onClose={onClose}>
      <div className="al-dialog">
        <div className="al-dialog-head">
          <div>
            <span className="al-tag-terra">
              {currentStep.phase && `${currentStep.phase} · `}步骤 {stepIdx + 1} / {steps.length}
            </span>
            <h2 id="al-cook-title">{recipe.title}</h2>
          </div>
          <button data-initial-focus className="al-close-x" type="button" aria-label="退出跟做模式" onClick={onClose}>
            ✕
          </button>
        </div>

        <div className="al-cook-progress" aria-hidden="true">
          <div className="al-cook-progress-bar" style={{ width: `${pct}%` }} />
        </div>

        <div className="al-cook-step-text">
          {currentStep.title && <h3>{currentStep.title}</h3>}
          {currentStep.alternative && (
            <div className="al-cook-method-switch" role="group" aria-label="选择制作方式（任选一种即可完成本步）">
              <button
                type="button"
                className={`al-chip ${!showingAlternative ? "active" : ""}`}
                aria-pressed={!showingAlternative}
                onClick={() => setMethodChoices(prev => ({ ...prev, [stepIdx]: "primary" }))}
              >
                {currentStep.primaryMethodLabel || "主要方法"}
              </button>
              <button
                type="button"
                className={`al-chip ${showingAlternative ? "active" : ""}`}
                aria-pressed={showingAlternative}
                onClick={() => setMethodChoices(prev => ({ ...prev, [stepIdx]: "alternative" }))}
              >
                {currentStep.alternativeMethodLabel || currentStep.alternative.title}
              </button>
            </div>
          )}
          <MarkdownBody source={displayedBody} />
          {currentStep.note && <p className="al-cook-step-note">{currentStep.note}</p>}
          {photos.length > 0 && <RecipePhotos key={stepIdx} photos={photos} label={currentStep.title ?? "步骤照片"} followAlong />}
        </div>

        <div className="al-timer-bar">
          <div>
            <div className="al-timer-label">
              {selectedDuration > 0 ? "步骤计时器" : "可选计时器（可按需设定时间）"}
            </div>
            <div className="al-timer-clock" aria-live="off">
              {formatClock(remainingSec)}
            </div>
            {durationOptions.length > 1 && (
              <div className="al-timer-presets" role="group" aria-label="选择计时时长">
                {durationOptions.map(option => (
                  <button
                    key={option.label}
                    type="button"
                    className={`al-chip ${selectedDuration === option.seconds ? "active" : ""}`}
                    aria-pressed={selectedDuration === option.seconds}
                    onClick={() => resetTimer(option.seconds)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            )}
            {activeReminder && (
              <p className="al-timer-reminder" role="status">
                {activeReminder}
              </p>
            )}
            {!activeReminder && nextReminder && !timerFinished && (
              <p className="al-muted-note">
                第 {nextReminder.atSeconds} 秒提醒：{nextReminder.text}
              </p>
            )}
            {timerFinished && <p className="al-muted-note" role="status">本步计时结束。</p>}
          </div>

          <div className="al-timer-controls">
            <button
              className="al-btn-primary"
              type="button"
              disabled={remainingSec <= 0 && !running}
              onClick={toggleTimer}
            >
              {running ? "暂停计时" : "开始计时"}
            </button>
            {selectedDuration > 0 && selectedDuration < 120 && (
              <button className="al-chip" type="button" onClick={() => addSeconds(15)}>
                +15 秒
              </button>
            )}
            <button className="al-chip" type="button" onClick={() => addSeconds(60)}>
              +1 分钟
            </button>
            <button className="al-chip" type="button" onClick={() => addSeconds(300)}>
              +5 分钟
            </button>
            <button className="al-chip" type="button" onClick={() => resetTimer()}>
              重置
            </button>
          </div>
        </div>

        <div className="al-cook-footer">
          <button
            className="al-btn-secondary"
            type="button"
            disabled={stepIdx === 0}
            onClick={() => moveStep(-1)}
          >
            ← 上一步
          </button>
          <button className="al-btn-primary" type="button" onClick={() => moveStep(1)}>
            {stepIdx === steps.length - 1 ? "完成" : "下一步 →"}
          </button>
        </div>
      </div>
    </FoodDialog>
  );
}
