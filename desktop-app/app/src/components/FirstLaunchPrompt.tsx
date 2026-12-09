import { ArrowRight, Settings } from "lucide-react";
import { useEffect, useRef } from "react";

export function FirstLaunchPrompt({
  onConfigure,
  onTry
}: {
  onConfigure: () => void;
  onTry: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const node = dialogRef.current;
    if (!node) return;
    if (!node.open) node.showModal();
    const onCancel = (event: Event) => {
      event.preventDefault();
      onTry();
    };
    node.addEventListener("cancel", onCancel);
    return () => node.removeEventListener("cancel", onCancel);
  }, [onTry]);

  return (
    <dialog
      ref={dialogRef}
      className="first-launch-dialog"
      aria-labelledby="first-launch-title"
      aria-describedby="first-launch-description"
    >
      <div className="first-launch-mark" aria-hidden="true">
        <Settings size={23} />
      </div>
      <p className="first-launch-eyebrow">首次使用</p>
      <h2 id="first-launch-title">欢迎使用小计</h2>
      <p id="first-launch-description">
        配置 API 后可使用大模型问答与辅助解释，也可以先体验本地分析和离线演示。
      </p>
      <div className="first-launch-actions">
        <button type="button" className="secondary" onClick={onTry}>
          先体验
          <ArrowRight size={16} />
        </button>
        <button type="button" onClick={onConfigure}>
          <Settings size={16} />
          配置 API
        </button>
      </div>
      <p className="first-launch-note">之后可随时从右上角设置中配置。</p>
    </dialog>
  );
}
