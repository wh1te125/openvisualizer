import express from 'express';
import cors from 'cors';
import * as path from 'path';
import * as fs from 'fs';
import chokidar from 'chokidar';
import { CoordinatorAgent } from './agents/CoordinatorAgent';

const app = express();
const port = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

let currentGraph: any = {
  techStack: { languages: [], frameworks: [], databases: [], agentFrameworks: [] },
  nodes: [],
  edges: [],
  scannedCount: 0,
  errors: []
};

let scannerPath = '';
let watcher: chokidar.FSWatcher | null = null;
let isScanning = false;

// Scan function helper
async function performScan(targetPath: string) {
  if (isScanning) return;
  isScanning = true;
  console.log(`[Server] Starting scan for: ${targetPath}`);

  try {
    const coordinator = new CoordinatorAgent(targetPath);
    currentGraph = await coordinator.runScan();
    scannerPath = targetPath;
    console.log(`[Server] Scan complete. Found ${currentGraph.nodes.length} nodes.`);
  } catch (err: any) {
    console.error('[Server] Error running scan:', err);
    currentGraph.errors.push(`Scan execution failed: ${err.message}`);
  } finally {
    isScanning = false;
  }
}

// Watcher helper
function setupWatcher(targetPath: string) {
  if (watcher) {
    watcher.close();
  }

  console.log(`[Server] Setting up file watcher for: ${targetPath}`);
  watcher = chokidar.watch(targetPath, {
    ignored: [
      /(^|[\/\\])\../, // Ignore hidden files
      '**/node_modules/**',
      '**/.git/**',
      '**/.gemini/**',
      '**/.agents/**',
      '**/dist/**',
      '**/build/**',
      '**/.next/**',
      '**/.venv/**',
      '**/__pycache__/**'
    ],
    persistent: true,
    ignoreInitial: true
  });

  const mtimeCache = new Map<string, number>();
  let debounceTimeout: NodeJS.Timeout | null = null;

  // Watch for changes to trigger AST re-parse (re-run scan)
  watcher.on('all', (event, filePath) => {
    // Only handle content change/add/unlink events
    if (event !== 'change' && event !== 'add' && event !== 'unlink') return;

    const ext = path.extname(filePath);
    const allowedExts = ['.js', '.jsx', '.ts', '.tsx', '.py', '.dart', '.prisma', '.sql', 'package.json'];
    
    if (allowedExts.includes(ext) || filePath.endsWith('package.json')) {
      try {
        const stats = fs.statSync(filePath);
        const lastMtime = mtimeCache.get(filePath) || 0;
        
        // Prevent infinite loops triggered by read-access time updates
        if (stats.mtimeMs <= lastMtime) {
          return;
        }
        mtimeCache.set(filePath, stats.mtimeMs);

        console.log(`[Server] File content change detected (${event}): ${filePath}. Re-scanning...`);
        
        if (debounceTimeout) {
          clearTimeout(debounceTimeout);
        }
        
        debounceTimeout = setTimeout(() => {
          performScan(targetPath);
        }, 1000);
      } catch (err) {
        // File may have been deleted, ignore
      }
    }
  });
}

// API Routes
app.get('/api/browse', (req, res) => {
  console.log('[Server] Spawning folder browser dialog...');
  
  // PowerShell script to open FolderBrowserDialog
  const psCommand = `
    Add-Type -AssemblyName System.Windows.Forms;
    $f = New-Object System.Windows.Forms.FolderBrowserDialog;
    $f.Description = "Select a project directory to scan";
    $f.ShowNewFolderButton = $true;
    $result = $f.ShowDialog();
    if ($result -eq [System.Windows.Forms.DialogResult]::OK) {
      Write-Output $f.SelectedPath
    }
  `;
  
  // Execute PowerShell command
  const formattedCommand = `powershell -NoProfile -ExecutionPolicy Bypass -Command "${psCommand.replace(/\n/g, ' ').replace(/"/g, '\\"')}"`;
  
  const { exec } = require('child_process');
  exec(formattedCommand, (err: any, stdout: string, stderr: any) => {
    if (err) {
      console.error('[Server] Browse folder error:', err, stderr);
      return res.status(500).json({ error: 'Failed to open folder browser' });
    }
    
    const selectedPath = stdout.trim();
    if (!selectedPath) {
      return res.json({ status: 'canceled' });
    }
    
    console.log(`[Server] Browse folder selected: ${selectedPath}`);
    res.json({ status: 'success', path: selectedPath });
  });
});

app.post('/api/scan', async (req, res) => {
  let targetPath = req.body.path;

  if (!targetPath) {
    return res.status(400).json({ error: 'No path specified. Please select or enter a path.' });
  }

  targetPath = path.resolve(targetPath);

  if (!fs.existsSync(targetPath)) {
    return res.status(400).json({ error: `Path does not exist: ${targetPath}` });
  }

  await performScan(targetPath);
  setupWatcher(targetPath);

  res.json({
    status: 'success',
    path: targetPath,
    stats: {
      nodes: currentGraph.nodes.length,
      edges: currentGraph.edges.length,
      filesScanned: currentGraph.scannedCount
    }
  });
});

app.get('/api/graph', (req, res) => {
  res.json(currentGraph);
});

app.get('/api/status', (req, res) => {
  res.json({
    isScanning,
    watchedPath: scannerPath,
    nodeCount: currentGraph.nodes.length,
    edgeCount: currentGraph.edges.length,
    errors: currentGraph.errors
  });
});

// Start the server
app.listen(port, () => {
  console.log(`===============================================`);
  console.log(`🚀 Scanner Service running on http://localhost:${port}`);
  console.log(`===============================================`);
});
