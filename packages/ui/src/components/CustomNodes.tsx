import { Handle, Position } from '@xyflow/react';
import { 
  Layers, 
  Globe, 
  Database, 
  Settings, 
  User, 
  CheckCircle, 
  Folder, 
  Sparkles,
  Table as TableIcon
} from 'lucide-react';

// Common node container style helper
export const getNodeColor = (type: string) => {
  switch (type) {
    case 'Page': return 'var(--color-page)';
    case 'Component': return 'var(--color-component)';
    case 'Api': return 'var(--color-api)';
    case 'Controller': return 'var(--color-controller)';
    case 'Service': return 'var(--color-service)';
    case 'Repository': return 'var(--color-repository)';
    case 'Database': return 'var(--color-database)';
    case 'Table': return 'var(--color-table)';
    case 'Agent': return 'var(--color-agent)';
    case 'Tool': return 'var(--color-tool)';
    case 'Feature': return 'var(--color-feature)';
    default: return 'var(--color-file)';
  }
};

interface NodeData {
  label: string;
  path: string;
  properties?: Record<string, any>;
  isExpanded?: boolean;
  canExpand?: boolean;
}

const renderExpandBadge = (data: NodeData) => {
  if (!data.isExpanded && !data.canExpand) return null;
  return (
    <span className={data.canExpand ? 'pulse-node' : ''} style={{
      fontSize: '8px',
      fontWeight: 'bold',
      background: data.isExpanded ? 'rgba(239, 68, 68, 0.2)' : 'rgba(16, 185, 129, 0.2)',
      color: data.isExpanded ? '#EF4444' : '#10B981',
      border: data.isExpanded ? '1px solid rgba(239, 68, 68, 0.4)' : '1px solid rgba(16, 185, 129, 0.5)',
      borderRadius: '3px',
      padding: '1px 4px',
      marginLeft: 'auto',
      whiteSpace: 'nowrap',
      flexShrink: 0
    }}>
      {data.isExpanded ? '[-]' : '[+]'}
    </span>
  );
};

// 1. Page Node
export const PageNode = ({ data, selected }: { data: NodeData; selected: boolean }) => {
  const layout = data.properties?.wireframeLayout || {};
  const elements = layout.elements || [];

  return (
    <div className={`glass-card`} style={{ 
      borderColor: selected ? 'var(--color-page)' : 'rgba(59, 130, 246, 0.3)',
      boxShadow: selected ? '0 0 15px rgba(59, 130, 246, 0.4)' : 'none',
      width: '240px',
      overflow: 'hidden'
    }}>
      <Handle type="target" position={Position.Top} />
      
      {/* Header */}
      <div style={{
        background: 'rgba(59, 130, 246, 0.1)',
        padding: '10px 12px',
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        borderBottom: '1px solid rgba(59, 130, 246, 0.2)'
      }}>
        <Globe size={16} color="var(--color-page)" />
        <div style={{ flex: 1, textAlign: 'left' }}>
          <div style={{ fontWeight: 600, fontSize: '14px', color: '#fff' }}>{data.label}</div>
          <div style={{ fontSize: '10px', color: 'var(--text-secondary)', wordBreak: 'break-all' }}>{data.path || '/'}</div>
        </div>
        {renderExpandBadge(data)}
      </div>

      {/* Wireframe Preview (Layer 4 UI Snapshot Mocking) */}
      <div style={{ padding: '10px', background: '#0F131E' }}>
        <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginBottom: '6px', textAlign: 'left', fontWeight: 'bold' }}>
          AST LAYOUT WIREFRAME
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          <div style={{ fontSize: '11px', background: 'rgba(255, 255, 255, 0.05)', padding: '4px 8px', borderRadius: '4px', textAlign: 'left', borderLeft: '2px solid var(--color-page)' }}>
            🏷️ Header / Nav
          </div>
          {elements.length > 0 ? (
            elements.map((el: string, idx: number) => (
              <div key={idx} style={{ 
                fontSize: '11px', 
                background: 'rgba(139, 92, 246, 0.08)', 
                padding: '4px 8px', 
                borderRadius: '4px', 
                textAlign: 'left',
                borderLeft: '2px solid var(--color-component)',
                color: '#D8B4FE'
              }}>
                📦 {el}
              </div>
            ))
          ) : (
            <div style={{ fontSize: '10px', color: 'var(--text-muted)', fontStyle: 'italic', textAlign: 'left', padding: '4px' }}>
              No child widgets detected
            </div>
          )}
          <div style={{ fontSize: '11px', background: 'rgba(255, 255, 255, 0.05)', padding: '4px 8px', borderRadius: '4px', textAlign: 'left', borderLeft: '2px solid var(--color-page)' }}>
            🏷️ Footer
          </div>
        </div>
      </div>

      <Handle type="source" position={Position.Bottom} />
    </div>
  );
};

// 2. Component Node
export const ComponentNode = ({ data, selected }: { data: NodeData; selected: boolean }) => {
  const elements = data.properties?.jsxElements || [];

  return (
    <div className={`glass-card`} style={{ 
      borderColor: selected ? 'var(--color-component)' : 'rgba(139, 92, 246, 0.3)',
      boxShadow: selected ? '0 0 15px rgba(139, 92, 246, 0.4)' : 'none',
      width: '200px'
    }}>
      <Handle type="target" position={Position.Top} />
      <div style={{
        background: 'rgba(139, 92, 246, 0.1)',
        padding: '8px 12px',
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        borderBottom: '1px solid rgba(139, 92, 246, 0.2)'
      }}>
        <Layers size={14} color="var(--color-component)" />
        <div style={{ flex: 1, textAlign: 'left' }}>
          <div style={{ fontWeight: 600, fontSize: '13px', color: '#fff' }}>{data.label}</div>
          <div style={{ fontSize: '9px', color: 'var(--text-muted)' }}>Component</div>
        </div>
        {renderExpandBadge(data)}
      </div>

      {elements.length > 0 && (
        <div style={{ padding: '8px', background: '#0F131E', display: 'flex', flexDirection: 'column', gap: '3px' }}>
          {elements.slice(0, 3).map((el: string, idx: number) => (
            <div key={idx} style={{ fontSize: '10px', color: 'var(--text-secondary)', textAlign: 'left' }}>
              • {el}
            </div>
          ))}
          {elements.length > 3 && (
            <div style={{ fontSize: '9px', color: 'var(--text-muted)', textAlign: 'left', paddingLeft: '8px' }}>
              + {elements.length - 3} more
            </div>
          )}
        </div>
      )}

      <Handle type="source" position={Position.Bottom} />
    </div>
  );
};

// 3. API Node
export const ApiNode = ({ data, selected }: { data: NodeData; selected: boolean }) => {
  const method = data.properties?.method || 'GET';
  const getMethodColor = (m: string) => {
    switch (m.toUpperCase()) {
      case 'GET': return '#10B981';
      case 'POST': return '#3B82F6';
      case 'PUT': return '#F59E0B';
      case 'DELETE': return '#EF4444';
      default: return '#8B5CF6';
    }
  };

  return (
    <div className={`glass-card`} style={{ 
      borderColor: selected ? 'var(--color-api)' : 'rgba(16, 185, 129, 0.3)',
      boxShadow: selected ? '0 0 15px rgba(16, 185, 129, 0.4)' : 'none',
      width: '220px',
      padding: '10px'
    }}>
      <Handle type="target" position={Position.Top} />
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <span style={{
          background: getMethodColor(method),
          color: '#fff',
          fontWeight: 'bold',
          fontSize: '10px',
          padding: '2px 6px',
          borderRadius: '4px'
        }}>
          {method}
        </span>
        <div style={{ flex: 1, textAlign: 'left', overflow: 'hidden' }}>
          <div style={{ fontWeight: 600, fontSize: '13px', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>
            {data.properties?.path || data.label}
          </div>
          <div style={{ fontSize: '9px', color: 'var(--text-muted)' }}>
            API Handler: {data.properties?.handler || 'inline'}
          </div>
        </div>
        {renderExpandBadge(data)}
      </div>
      <Handle type="source" position={Position.Bottom} />
    </div>
  );
};

// 4. Controller/Service/Repository Node
export const ServiceNode = ({ data, selected }: { data: NodeData; selected: boolean }) => {
  const methods = data.properties?.methods || [];

  return (
    <div className={`glass-card`} style={{ 
      borderColor: selected ? getNodeColor('Service') : 'rgba(245, 158, 11, 0.3)',
      boxShadow: selected ? '0 0 15px rgba(245, 158, 11, 0.4)' : 'none',
      width: '180px',
      padding: '10px'
    }}>
      <Handle type="target" position={Position.Top} />
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: methods.length > 0 ? '6px' : '0', width: '100%' }}>
        <Settings size={14} color="var(--color-service)" />
        <div style={{ flex: 1, textAlign: 'left' }}>
          <div style={{ fontWeight: 600, fontSize: '12px' }}>{data.label}</div>
          <div style={{ fontSize: '9px', color: 'var(--text-muted)' }}>Backend Logic</div>
        </div>
        {renderExpandBadge(data)}
      </div>

      {methods.length > 0 && (
        <div style={{ borderTop: '1px solid rgba(255,255,255,0.05)', paddingTop: '6px', display: 'flex', flexDirection: 'column', gap: '2px' }}>
          {methods.slice(0, 3).map((m: string, idx: number) => (
            <div key={idx} style={{ fontSize: '9.5px', color: '#A7F3D0', textAlign: 'left', fontFamily: 'monospace' }}>
              ⚙️ {m}()
            </div>
          ))}
        </div>
      )}
      <Handle type="source" position={Position.Bottom} />
    </div>
  );
};

// 5. Database Table Node
export const TableNode = ({ data, selected }: { data: NodeData; selected: boolean }) => {
  const columns = data.properties?.columns || [];

  return (
    <div className={`glass-card`} style={{ 
      borderColor: selected ? 'var(--color-table)' : 'rgba(239, 68, 68, 0.3)',
      boxShadow: selected ? '0 0 15px rgba(239, 68, 68, 0.4)' : 'none',
      width: '200px'
    }}>
      <Handle type="target" position={Position.Top} />
      
      <div style={{
        background: 'rgba(239, 68, 68, 0.1)',
        padding: '8px 12px',
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        borderBottom: '1px solid rgba(239, 68, 68, 0.2)'
      }}>
        <TableIcon size={14} color="var(--color-table)" />
        <div style={{ flex: 1, textAlign: 'left' }}>
          <div style={{ fontWeight: 600, fontSize: '13px', color: '#fff' }}>{data.label}</div>
          <div style={{ fontSize: '9px', color: 'var(--text-secondary)' }}>DB Table</div>
        </div>
        {renderExpandBadge(data)}
      </div>

      {columns.length > 0 && (
        <div style={{ padding: '6px 10px', background: '#0F131E', display: 'flex', flexDirection: 'column', gap: '3px' }}>
          {columns.slice(0, 5).map((col: any, idx: number) => (
            <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px' }}>
              <span style={{ color: col.isId ? '#FBCFE8' : '#D1D5DB', fontWeight: col.isId ? 'bold' : 'normal' }}>
                {col.isId ? '🔑 ' : ''}{col.name}
              </span>
              <span style={{ color: 'var(--text-muted)', fontFamily: 'monospace' }}>{col.type}</span>
            </div>
          ))}
          {columns.length > 5 && (
            <div style={{ fontSize: '9px', color: 'var(--text-muted)', textAlign: 'left', fontStyle: 'italic' }}>
              + {columns.length - 5} more columns
            </div>
          )}
        </div>
      )}

      <Handle type="source" position={Position.Bottom} />
    </div>
  );
};

// 6. Agent Node
export const AgentNode = ({ data, selected }: { data: NodeData; selected: boolean }) => {
  const isStep = data.properties?.isWorkflowStep;

  return (
    <div className={`glass-card`} style={{ 
      borderColor: selected ? 'var(--color-agent)' : 'rgba(217, 70, 239, 0.3)',
      boxShadow: selected ? '0 0 15px rgba(217, 70, 239, 0.4)' : 'none',
      width: '210px',
      padding: '10px'
    }}>
      <Handle type="target" position={Position.Top} />
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px', width: '100%' }}>
        {isStep ? (
          <Sparkles size={14} color="var(--color-agent)" />
        ) : (
          <User size={14} color="var(--color-agent)" />
        )}
        <div style={{ flex: 1, textAlign: 'left' }}>
          <div style={{ fontWeight: 600, fontSize: '13px' }}>{data.label}</div>
          <div style={{ fontSize: '9px', color: 'var(--text-muted)' }}>
            {isStep ? 'LangGraph Node' : 'CrewAI Agent'}
          </div>
        </div>
        {renderExpandBadge(data)}
      </div>

      {data.properties?.role && (
        <div style={{ fontSize: '10px', color: 'var(--text-secondary)', textAlign: 'left', background: 'rgba(0,0,0,0.2)', padding: '4px 6px', borderRadius: '4px' }}>
          <strong>Role:</strong> {data.properties.role}
        </div>
      )}

      <Handle type="source" position={Position.Bottom} />
    </div>
  );
};

// 7. Feature Node (Layer 7 Completeness Scorer Node)
export const FeatureNode = ({ data, selected }: { data: NodeData; selected: boolean }) => {
  const score = data.properties?.score || 0;
  const level = data.properties?.level || 'Mock';

  const getProgressColor = (s: number) => {
    if (s === 100) return 'var(--color-feature)';
    if (s >= 75) return '#06B6D4'; // Cyan
    if (s >= 50) return '#F59E0B'; // Amber
    return '#EF4444';             // Red
  };

  return (
    <div className={`glass-card`} style={{ 
      borderColor: selected ? 'var(--color-feature)' : 'rgba(132, 204, 22, 0.3)',
      boxShadow: selected ? '0 0 15px rgba(132, 204, 22, 0.4)' : 'none',
      width: '230px',
      padding: '12px'
    }}>
      <Handle type="target" position={Position.Top} />
      
      {/* Title */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <CheckCircle size={14} color="var(--color-feature)" />
          <span style={{ fontWeight: 600, fontSize: '13px' }}>{data.label}</span>
        </div>
        <span style={{
          fontSize: '9px',
          fontWeight: 'bold',
          background: 'rgba(255,255,255,0.05)',
          padding: '2px 5px',
          borderRadius: '4px',
          color: getProgressColor(score)
        }}>
          {level}
        </span>
      </div>

      {/* Progress bar */}
      <div style={{ marginBottom: '8px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px', color: 'var(--text-secondary)', marginBottom: '3px' }}>
          <span>Completeness Score</span>
          <strong>{score}%</strong>
        </div>
        <div style={{ height: '5px', background: 'rgba(255,255,255,0.05)', borderRadius: '3px', overflow: 'hidden' }}>
          <div style={{
            height: '100%',
            width: `${score}%`,
            background: getProgressColor(score),
            transition: 'width 0.5s ease-in-out'
          }} />
        </div>
      </div>

      <Handle type="source" position={Position.Bottom} />
    </div>
  );
};

// 8. File Node
export const FileNode = ({ data, selected }: { data: NodeData; selected: boolean }) => {
  return (
    <div className="glass-card" style={{ 
      borderColor: selected ? 'var(--color-file)' : 'rgba(107, 114, 128, 0.3)',
      boxShadow: selected ? '0 0 15px rgba(107, 114, 128, 0.4)' : 'none',
      width: '180px',
      padding: '8px 12px'
    }}>
      <Handle type="target" position={Position.Top} />
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', width: '100%' }}>
        <Folder size={14} color="var(--color-file)" />
        <div style={{ flex: 1, textAlign: 'left', overflow: 'hidden' }}>
          <div style={{ fontWeight: 600, fontSize: '12px', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>{data.label}</div>
          <div style={{ fontSize: '9px', color: 'var(--text-muted)' }}>File Node</div>
        </div>
        {renderExpandBadge(data)}
      </div>
      <Handle type="source" position={Position.Bottom} />
    </div>
  );
};

// 9. Database Node
export const DatabaseNode = ({ data, selected }: { data: NodeData; selected: boolean }) => {
  return (
    <div className="glass-card" style={{ 
      borderColor: selected ? 'var(--color-database)' : 'rgba(249, 115, 22, 0.3)',
      boxShadow: selected ? '0 0 15px rgba(249, 115, 22, 0.4)' : 'none',
      width: '180px',
      padding: '8px 12px'
    }}>
      <Handle type="target" position={Position.Top} />
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', width: '100%' }}>
        <Database size={14} color="var(--color-database)" />
        <div style={{ flex: 1, textAlign: 'left' }}>
          <div style={{ fontWeight: 600, fontSize: '12px' }}>{data.label}</div>
          <div style={{ fontSize: '9px', color: 'var(--text-muted)' }}>Database Manager</div>
        </div>
        {renderExpandBadge(data)}
      </div>
      <Handle type="source" position={Position.Bottom} />
    </div>
  );
};
