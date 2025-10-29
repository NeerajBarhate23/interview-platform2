import { useRef, useEffect, useState } from 'react';
import { Pencil, Eraser, Square, Circle, Minus, Download, Trash2, Palette } from 'lucide-react';
import { Button } from './ui/button';
import { Slider } from './ui/slider';
import { Toggle } from './ui/toggle';
import { Separator } from './ui/separator';
import { projectId } from '../utils/supabase/info';

type Tool = 'pen' | 'eraser' | 'rectangle' | 'circle' | 'line';

interface WhiteboardProps {
  sessionId: string;
  accessToken: string;
  hasAccess: boolean;
}

interface DrawingPath {
  tool: Tool;
  color: string;
  lineWidth: number;
  points: { x: number; y: number }[];
}

const COLORS = ['#000000', '#FF0000', '#00FF00', '#0000FF', '#FFFF00', '#FF00FF', '#00FFFF', '#FFA500'];

export function Whiteboard({ sessionId, accessToken, hasAccess }: WhiteboardProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [tool, setTool] = useState<Tool>('pen');
  const [color, setColor] = useState('#000000');
  const [lineWidth, setLineWidth] = useState(3);
  const [paths, setPaths] = useState<DrawingPath[]>([]);
  const [currentPath, setCurrentPath] = useState<DrawingPath | null>(null);
  const [startPoint, setStartPoint] = useState<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const resizeCanvas = () => {
      const rect = canvas.getBoundingClientRect();
      canvas.width = rect.width;
      canvas.height = rect.height;
      redrawCanvas();
    };

    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);

    return () => window.removeEventListener('resize', resizeCanvas);
  }, []);

  useEffect(() => {
    redrawCanvas();
  }, [paths]);

  const redrawCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    paths.forEach((path) => {
      if (path.points.length === 0) return;

      ctx.strokeStyle = path.color;
      ctx.lineWidth = path.lineWidth;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      if (path.tool === 'pen' || path.tool === 'eraser') {
        ctx.beginPath();
        ctx.moveTo(path.points[0].x, path.points[0].y);
        path.points.forEach((point) => {
          ctx.lineTo(point.x, point.y);
        });
        ctx.stroke();
      } else if (path.tool === 'line' && path.points.length >= 2) {
        const start = path.points[0];
        const end = path.points[path.points.length - 1];
        ctx.beginPath();
        ctx.moveTo(start.x, start.y);
        ctx.lineTo(end.x, end.y);
        ctx.stroke();
      } else if (path.tool === 'rectangle' && path.points.length >= 2) {
        const start = path.points[0];
        const end = path.points[path.points.length - 1];
        ctx.strokeRect(start.x, start.y, end.x - start.x, end.y - start.y);
      } else if (path.tool === 'circle' && path.points.length >= 2) {
        const start = path.points[0];
        const end = path.points[path.points.length - 1];
        const radius = Math.sqrt(Math.pow(end.x - start.x, 2) + Math.pow(end.y - start.y, 2));
        ctx.beginPath();
        ctx.arc(start.x, start.y, radius, 0, 2 * Math.PI);
        ctx.stroke();
      }
    });
  };

  const getCoordinates = (e: React.MouseEvent<HTMLCanvasElement>): { x: number; y: number } => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };

    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!hasAccess) return;

    const point = getCoordinates(e);
    setIsDrawing(true);
    setStartPoint(point);

    const newPath: DrawingPath = {
      tool,
      color: tool === 'eraser' ? '#FFFFFF' : color,
      lineWidth: tool === 'eraser' ? lineWidth * 3 : lineWidth,
      points: [point],
    };

    setCurrentPath(newPath);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDrawing || !hasAccess || !currentPath) return;

    const point = getCoordinates(e);

    if (tool === 'pen' || tool === 'eraser') {
      setCurrentPath({
        ...currentPath,
        points: [...currentPath.points, point],
      });

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (!ctx) return;

      ctx.strokeStyle = currentPath.color;
      ctx.lineWidth = currentPath.lineWidth;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      ctx.beginPath();
      const lastPoint = currentPath.points[currentPath.points.length - 1];
      ctx.moveTo(lastPoint.x, lastPoint.y);
      ctx.lineTo(point.x, point.y);
      ctx.stroke();
    } else {
      // For shapes, update the end point
      setCurrentPath({
        ...currentPath,
        points: [currentPath.points[0], point],
      });
      
      // Redraw with temporary shape
      redrawCanvas();
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (!ctx || !startPoint) return;

      ctx.strokeStyle = currentPath.color;
      ctx.lineWidth = currentPath.lineWidth;

      if (tool === 'line') {
        ctx.beginPath();
        ctx.moveTo(startPoint.x, startPoint.y);
        ctx.lineTo(point.x, point.y);
        ctx.stroke();
      } else if (tool === 'rectangle') {
        ctx.strokeRect(startPoint.x, startPoint.y, point.x - startPoint.x, point.y - startPoint.y);
      } else if (tool === 'circle') {
        const radius = Math.sqrt(Math.pow(point.x - startPoint.x, 2) + Math.pow(point.y - startPoint.y, 2));
        ctx.beginPath();
        ctx.arc(startPoint.x, startPoint.y, radius, 0, 2 * Math.PI);
        ctx.stroke();
      }
    }
  };

  const handleMouseUp = () => {
    if (!isDrawing || !currentPath) return;

    setIsDrawing(false);
    setPaths([...paths, currentPath]);
    setCurrentPath(null);
    setStartPoint(null);

    // Save to backend
    saveWhiteboard([...paths, currentPath]);
  };

  const saveWhiteboard = async (updatedPaths: DrawingPath[]) => {
    try {
      await fetch(`https://${projectId}.supabase.co/functions/v1/make-server-5f0c8237/sessions/${sessionId}/whiteboard`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ whiteboardData: JSON.stringify(updatedPaths) }),
      });
    } catch (error) {
      console.error('Error saving whiteboard:', error);
    }
  };

  const clearCanvas = () => {
    if (!hasAccess) return;
    setPaths([]);
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (ctx && canvas) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    saveWhiteboard([]);
  };

  const downloadCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const url = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.download = 'whiteboard.png';
    link.href = url;
    link.click();
  };

  return (
    <div className="h-full flex flex-col bg-white">
      {/* Toolbar */}
      <div className="flex items-center gap-2 p-3 border-b bg-gray-50 flex-wrap">
        <div className="flex items-center gap-1">
          <Toggle
            pressed={tool === 'pen'}
            onPressedChange={() => setTool('pen')}
            disabled={!hasAccess}
          >
            <Pencil className="w-4 h-4" />
          </Toggle>
          <Toggle
            pressed={tool === 'eraser'}
            onPressedChange={() => setTool('eraser')}
            disabled={!hasAccess}
          >
            <Eraser className="w-4 h-4" />
          </Toggle>
          <Toggle
            pressed={tool === 'line'}
            onPressedChange={() => setTool('line')}
            disabled={!hasAccess}
          >
            <Minus className="w-4 h-4" />
          </Toggle>
          <Toggle
            pressed={tool === 'rectangle'}
            onPressedChange={() => setTool('rectangle')}
            disabled={!hasAccess}
          >
            <Square className="w-4 h-4" />
          </Toggle>
          <Toggle
            pressed={tool === 'circle'}
            onPressedChange={() => setTool('circle')}
            disabled={!hasAccess}
          >
            <Circle className="w-4 h-4" />
          </Toggle>
        </div>

        <Separator orientation="vertical" className="h-8" />

        <div className="flex items-center gap-2">
          <Palette className="w-4 h-4" />
          {COLORS.map((c) => (
            <button
              key={c}
              onClick={() => setColor(c)}
              disabled={!hasAccess || tool === 'eraser'}
              className={`w-6 h-6 rounded border-2 ${color === c ? 'border-gray-900' : 'border-gray-300'} ${!hasAccess || tool === 'eraser' ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
              style={{ backgroundColor: c }}
            />
          ))}
        </div>

        <Separator orientation="vertical" className="h-8" />

        <div className="flex items-center gap-2 min-w-[150px]">
          <span className="text-sm">Size:</span>
          <Slider
            value={[lineWidth]}
            onValueChange={(value) => setLineWidth(value[0])}
            min={1}
            max={20}
            step={1}
            disabled={!hasAccess}
            className="w-24"
          />
        </div>

        <div className="ml-auto flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={downloadCanvas}>
            <Download className="w-4 h-4 mr-1" />
            Download
          </Button>
          <Button variant="outline" size="sm" onClick={clearCanvas} disabled={!hasAccess}>
            <Trash2 className="w-4 h-4 mr-1" />
            Clear
          </Button>
        </div>
      </div>

      {/* Canvas */}
      <div className="flex-1 relative overflow-hidden">
        {!hasAccess && (
          <div className="absolute inset-0 bg-black/50 flex items-center justify-center z-10">
            <div className="bg-white p-6 rounded-lg shadow-lg text-center">
              <p className="text-lg">You don't have access to the whiteboard</p>
              <p className="text-sm text-gray-600 mt-2">Wait for the host to grant you access</p>
            </div>
          </div>
        )}
        <canvas
          ref={canvasRef}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          className="w-full h-full cursor-crosshair"
          style={{ touchAction: 'none' }}
        />
      </div>
    </div>
  );
}
