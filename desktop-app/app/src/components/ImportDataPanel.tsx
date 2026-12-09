import { CheckCircle2, FileSpreadsheet, Upload } from "lucide-react";
import type { DataProfile } from "../types";
import type { OfflineDemoId } from "../offlineDemo";
import { SampleDemoMenu } from "./SampleDemoMenu";

export function ImportDataPanel({
  file,
  profile,
  isWorking,
  onPickFile,
  onOfflineDemo
}: {
  file: File | null;
  profile: DataProfile | null;
  isWorking: boolean;
  onPickFile: () => void;
  onOfflineDemo: (id: OfflineDemoId) => void;
}) {
  return (
    <div className="import-data-panel">
      <div className="import-heading">
        <h2>导入数据</h2>
        <p>选择 CSV / Excel，或点「示例」选择主题与计量模型。读取成功后再继续。</p>
      </div>
      <div className="import-file-icon" aria-hidden="true">
        <FileSpreadsheet size={36} />
      </div>
      <div className="import-actions">
        <button type="button" className="file-button" disabled={isWorking} onClick={onPickFile}>
          <Upload size={16} />
          选择文件
        </button>
        <SampleDemoMenu disabled={isWorking} onSelect={onOfflineDemo} />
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
