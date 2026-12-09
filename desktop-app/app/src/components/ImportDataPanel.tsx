import { CheckCircle2, ChevronDown, FileSpreadsheet, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { DataProfile } from "../types";
import { OFFLINE_DEMO_OPTIONS, type OfflineDemoId } from "../offlineDemo";

export function ImportDataPanel({
  file,
  profile,
  isWorking,
  onPickFile,
  onLoadSample,
  onOfflineDemo
}: {
  file: File | null;
  profile: DataProfile | null;
  isWorking: boolean;
  onPickFile: () => void;
  onLoadSample: () => void;
  onOfflineDemo: (id: OfflineDemoId) => void;
}) {
  const [demoOpen, setDemoOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!demoOpen) return;
    const onDoc = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setDemoOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [demoOpen]);

  return (
    <div className="import-data-panel">
      <div className="import-heading">
        <h2>导入数据</h2>
        <p>选择 CSV / Excel，或用示例 / 离线演示。读取成功后再继续。</p>
      </div>
      <div className="import-file-icon" aria-hidden="true">
        <FileSpreadsheet size={36} />
      </div>
      <div className="import-actions">
        <button type="button" className="file-button" disabled={isWorking} onClick={onPickFile}>
          <Upload size={16} />
          选择文件
        </button>
        <button type="button" className="secondary" disabled={isWorking} onClick={onLoadSample}>
          <Upload size={16} />
          官方示例
        </button>
        <div className="demo-menu" ref={menuRef}>
          <button
            type="button"
            className="secondary"
            disabled={isWorking}
            aria-expanded={demoOpen}
            onClick={() => setDemoOpen((open) => !open)}
          >
            <Upload size={16} />
            离线演示
            <ChevronDown size={14} />
          </button>
          {demoOpen ? (
            <div className="demo-menu-list" role="menu">
              {OFFLINE_DEMO_OPTIONS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="menuitem"
                  disabled={isWorking}
                  onClick={() => {
                    setDemoOpen(false);
                    onOfflineDemo(item.id);
                  }}
                >
                  <strong>{item.title}</strong>
                  <span>{item.blurb}</span>
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </div>
      <p className="note">CSV / Excel · 本地读取 · 演示无需后端</p>
      {file ? (
        <div className="import-selected">
          <FileSpreadsheet size={18} />
          <div>
            <strong>{file.name}</strong>
            <p>
              {profile
                ? `${profile.rows} 行 · ${profile.columns_count} 个字段 · 已读取`
                : "已选择文件，点下方「读取数据」继续。"}
            </p>
          </div>
          {profile ? <CheckCircle2 size={18} /> : null}
        </div>
      ) : null}
    </div>
  );
}
