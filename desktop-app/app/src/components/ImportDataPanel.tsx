import { CheckCircle2, FileSpreadsheet, Upload } from "lucide-react";
import type { DataProfile } from "../types";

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
  onOfflineDemo: () => void;
}) {
  return (
    <div className="import-data-panel">
      <div className="import-heading">
        <span>第 1 步</span>
        <h2>导入数据</h2>
        <p>中栏选择 CSV / Excel，或使用示例与离线演示。读取成功后再进入研究设定。</p>
      </div>
      <div className="import-file-icon" aria-hidden="true">
        <FileSpreadsheet size={36} />
      </div>
      <div className="import-actions">
        <button type="button" className="file-button" disabled={isWorking} onClick={onPickFile}>
          <Upload size={16} />
          选择数据文件
        </button>
        <button type="button" className="secondary" disabled={isWorking} onClick={onLoadSample}>
          <Upload size={16} />
          使用示例数据
        </button>
        <button type="button" disabled={isWorking} onClick={onOfflineDemo}>
          <Upload size={16} />
          离线演示（无需后端）
        </button>
      </div>
      <p className="note">CSV / Excel · 本地读取</p>
      {file ? (
        <div className="import-selected">
          <FileSpreadsheet size={18} />
          <div>
            <strong>{file.name}</strong>
            <p>
              {profile
                ? `${profile.rows} 行 · ${profile.columns_count} 个字段 · 已读取`
                : "文件已选择，点击下方主按钮「读取数据」继续。"}
            </p>
          </div>
          {profile ? <CheckCircle2 size={18} /> : null}
        </div>
      ) : null}
    </div>
  );
}
