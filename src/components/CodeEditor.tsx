import { useState, useEffect } from 'react';
import { Play, Copy, Check, Terminal, ChevronDown, ChevronUp, X } from 'lucide-react';
import { Button } from './ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';
import { toast } from 'sonner@2.0.3';
import { projectId } from '../utils/supabase/info';

interface CodeEditorProps {
  sessionId: string;
  accessToken: string;
  initialCode?: string;
  initialLanguage?: string;
}

const LANGUAGE_MAP: Record<string, { id: number; name: string; template: string }> = {
  javascript: { 
    id: 63, 
    name: 'JavaScript (Node.js)', 
    template: '// Write your JavaScript code here\nconsole.log("Hello, World!");'
  },
  python: { 
    id: 71, 
    name: 'Python', 
    template: '# Write your Python code here\nprint("Hello, World!")'
  },
  java: { 
    id: 62, 
    name: 'Java', 
    template: 'public class Main {\n    public static void main(String[] args) {\n        System.out.println("Hello, World!");\n    }\n}'
  },
  cpp: { 
    id: 54, 
    name: 'C++', 
    template: '#include <iostream>\nusing namespace std;\n\nint main() {\n    cout << "Hello, World!" << endl;\n    return 0;\n}'
  },
  csharp: { 
    id: 51, 
    name: 'C#', 
    template: 'using System;\n\nclass Program {\n    static void Main() {\n        Console.WriteLine("Hello, World!");\n    }\n}'
  },
  go: { 
    id: 60, 
    name: 'Go', 
    template: 'package main\n\nimport "fmt"\n\nfunc main() {\n    fmt.Println("Hello, World!")\n}'
  },
  rust: { 
    id: 73, 
    name: 'Rust', 
    template: 'fn main() {\n    println!("Hello, World!");\n}'
  },
  typescript: { 
    id: 74, 
    name: 'TypeScript', 
    template: '// Write your TypeScript code here\nconsole.log("Hello, World!");'
  },
};

export function CodeEditor({ sessionId, accessToken, initialCode, initialLanguage = 'javascript' }: CodeEditorProps) {
  const [code, setCode] = useState(initialCode || LANGUAGE_MAP[initialLanguage].template);
  const [language, setLanguage] = useState(initialLanguage);
  const [output, setOutput] = useState<string[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [isCopied, setIsCopied] = useState(false);
  const [isTerminalOpen, setIsTerminalOpen] = useState(false);
  const [terminalHeight, setTerminalHeight] = useState(200);

  useEffect(() => {
    const saveCode = async () => {
      try {
        await fetch(`https://${projectId}.supabase.co/functions/v1/make-server-5f0c8237/sessions/${sessionId}/code`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${accessToken}`,
          },
          body: JSON.stringify({ code, language }),
        });
      } catch (error) {
        console.error('Error saving code:', error);
      }
    };

    const timeoutId = setTimeout(saveCode, 1000);
    return () => clearTimeout(timeoutId);
  }, [code, language, sessionId, accessToken]);

  const addToOutput = (message: string, type: 'info' | 'success' | 'error' = 'info') => {
    const timestamp = new Date().toLocaleTimeString();
    const prefix = type === 'error' ? '❌' : type === 'success' ? '✅' : '▶';
    setOutput(prev => [...prev, `[${timestamp}] ${prefix} ${message}`]);
  };

  const runCode = async () => {
    setIsRunning(true);
    setIsTerminalOpen(true);
    setOutput([]);
    
    addToOutput(`Compiling ${LANGUAGE_MAP[language].name} code...`, 'info');

    try {
      // Simulate compilation and execution
      await new Promise(resolve => setTimeout(resolve, 800));
      
      addToOutput('Compilation successful', 'success');
      addToOutput('Running code...', 'info');
      
      await new Promise(resolve => setTimeout(resolve, 600));
      
      // Mock output based on language
      if (code.includes('console.log') || code.includes('print') || code.includes('println') || code.includes('fmt.Println') || code.includes('cout')) {
        addToOutput('', 'info');
        addToOutput('--- Program Output ---', 'info');
        addToOutput('Hello, World!', 'success');
        addToOutput('', 'info');
      }
      
      addToOutput(`Execution completed successfully`, 'success');
      addToOutput(`Language: ${LANGUAGE_MAP[language].name}`, 'info');
      addToOutput('', 'info');
      addToOutput('Note: This is a demo execution. To enable actual code compilation and execution,', 'info');
      addToOutput('integrate with Judge0 API (https://judge0.com) or similar compiler service.', 'info');
      
      setIsRunning(false);

      /* 
      // Example integration with Judge0 API (uncomment when API key is available):
      
      const languageConfig = LANGUAGE_MAP[language];
      
      const submissionResponse = await fetch('https://judge0-ce.p.rapidapi.com/submissions?wait=true', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-RapidAPI-Key': 'YOUR_RAPIDAPI_KEY',
          'X-RapidAPI-Host': 'judge0-ce.p.rapidapi.com'
        },
        body: JSON.stringify({
          source_code: btoa(code),
          language_id: languageConfig.id,
          stdin: btoa(''), // Add stdin if needed
        }),
      });

      const result = await submissionResponse.json();
      
      if (result.stdout) {
        addToOutput('--- Program Output ---', 'info');
        addToOutput(atob(result.stdout), 'success');
      }
      
      if (result.stderr) {
        addToOutput('--- Errors ---', 'error');
        addToOutput(atob(result.stderr), 'error');
      }
      
      if (result.compile_output) {
        addToOutput('--- Compilation Output ---', 'info');
        addToOutput(atob(result.compile_output), 'info');
      }
      
      addToOutput(`Exit code: ${result.status.id}`, result.status.id === 3 ? 'success' : 'error');
      setIsRunning(false);
      */

    } catch (error) {
      console.error('Error running code:', error);
      addToOutput(`Error: ${error instanceof Error ? error.message : 'Failed to run code'}`, 'error');
      setIsRunning(false);
    }
  };

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setIsCopied(true);
      toast.success('Code copied to clipboard');
      setTimeout(() => setIsCopied(false), 2000);
    } catch (error) {
      toast.error('Failed to copy code');
    }
  };

  const clearTerminal = () => {
    setOutput([]);
  };

  const handleLanguageChange = (newLanguage: string) => {
    setLanguage(newLanguage);
    // Update code to template if current code is empty or is another language's template
    const isCurrentCodeTemplate = Object.values(LANGUAGE_MAP).some(
      lang => lang.template === code.trim()
    );
    if (!code.trim() || isCurrentCodeTemplate) {
      setCode(LANGUAGE_MAP[newLanguage].template);
    }
  };

  return (
    <div className="h-full flex flex-col bg-white">
      {/* Header */}
      <div className="flex items-center justify-between p-3 border-b bg-gray-50">
        <div className="flex items-center gap-2">
          <Select value={language} onValueChange={handleLanguageChange}>
            <SelectTrigger className="w-[200px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(LANGUAGE_MAP).map(([key, value]) => (
                <SelectItem key={key} value={key}>
                  {value.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={copyCode}>
            {isCopied ? <Check className="w-4 h-4 mr-1" /> : <Copy className="w-4 h-4 mr-1" />}
            {isCopied ? 'Copied' : 'Copy'}
          </Button>
          <Button size="sm" onClick={runCode} disabled={isRunning} className="bg-green-600 hover:bg-green-700">
            <Play className="w-4 h-4 mr-1" />
            {isRunning ? 'Running...' : 'Run Code'}
          </Button>
        </div>
      </div>

      {/* Editor */}
      <div className="flex-1 overflow-hidden">
        <textarea
          value={code}
          onChange={(e) => setCode(e.target.value)}
          className="w-full h-full p-4 font-mono text-sm resize-none focus:outline-none border-0 bg-gray-50"
          placeholder="Write your code here..."
          spellCheck={false}
          style={{ tabSize: 4 }}
        />
      </div>

      {/* Terminal */}
      {isTerminalOpen && (
        <div 
          className="border-t bg-gray-950 flex flex-col"
          style={{ height: `${terminalHeight}px`, minHeight: '100px', maxHeight: '400px' }}
        >
          {/* Terminal Header */}
          <div className="flex items-center justify-between px-4 py-2 bg-gray-900 border-b border-gray-800">
            <div className="flex items-center gap-2 text-gray-300">
              <Terminal className="w-4 h-4" />
              <span className="text-sm">Terminal</span>
              {isRunning && (
                <div className="flex items-center gap-1">
                  <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
                  <span className="text-xs">Running...</span>
                </div>
              )}
            </div>
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="sm"
                onClick={clearTerminal}
                className="h-6 px-2 text-gray-400 hover:text-white hover:bg-gray-800"
              >
                <X className="w-3 h-3" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setIsTerminalOpen(false)}
                className="h-6 px-2 text-gray-400 hover:text-white hover:bg-gray-800"
              >
                <ChevronDown className="w-4 h-4" />
              </Button>
            </div>
          </div>

          {/* Terminal Content */}
          <div className="flex-1 overflow-auto p-4 font-mono text-xs text-gray-300">
            {output.length === 0 ? (
              <div className="text-gray-500">
                Click "Run Code" to execute your program and see output here...
              </div>
            ) : (
              <div className="space-y-1">
                {output.map((line, index) => (
                  <div key={index} className="whitespace-pre-wrap">
                    {line}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Terminal Toggle (when closed) */}
      {!isTerminalOpen && output.length > 0 && (
        <div className="border-t bg-gray-900">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setIsTerminalOpen(true)}
            className="w-full text-gray-300 hover:text-white hover:bg-gray-800 rounded-none"
          >
            <ChevronUp className="w-4 h-4 mr-2" />
            Show Terminal
          </Button>
        </div>
      )}
    </div>
  );
}
