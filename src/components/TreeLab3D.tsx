import React, { useRef, useEffect, useState, useCallback } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three-stdlib';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Trash2, RotateCcw, Edit3, Link, Unlink, Sparkles, Trees, Settings } from 'lucide-react';
import { toast } from 'sonner';

interface TreeNode {
  id: string;
  label: string;
  type: 'feature' | 'split' | 'leaf';
  position: { x: number; y: number; z: number };
  children: string[];
  parent?: string;
  metadata?: { [key: string]: any };
}

interface NodeTemplate {
  type: 'feature' | 'split' | 'leaf';
  label: string;
  color: string;
  description: string;
}

const nodeTemplates: NodeTemplate[] = [
  { type: 'feature', label: 'Feature Node', color: '#6366f1', description: 'Decision feature' },
  { type: 'split', label: 'Split Node', color: '#f59e0b', description: 'Conditional split' },
  { type: 'leaf', label: 'Leaf Node', color: '#10b981', description: 'Final decision' }
];

const TreeLab3D: React.FC = () => {
  const mountRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<THREE.Scene>();
  const rendererRef = useRef<THREE.WebGLRenderer>();
  const cameraRef = useRef<THREE.PerspectiveCamera>();
  const controlsRef = useRef<OrbitControls>();
  const raycasterRef = useRef<THREE.Raycaster>();
  const mouseRef = useRef<THREE.Vector2>();
  
  const [nodes, setNodes] = useState<TreeNode[]>([]);
  const [selectedNode, setSelectedNode] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [connectingFrom, setConnectingFrom] = useState<string | null>(null);
  const [editingNode, setEditingNode] = useState<string | null>(null);
  const [editLabel, setEditLabel] = useState('');
  
  const nodeRefs = useRef<Map<string, THREE.Mesh>>(new Map());
  const connectionRefs = useRef<Map<string, THREE.Line>>(new Map());
  const labelRefs = useRef<Map<string, THREE.Sprite>>(new Map());

  // Initialize default tree with better spacing and unique names
  const initializeDefaultTree = useCallback(() => {
    const defaultNodes: TreeNode[] = [
      {
        id: 'root',
        label: 'Customer Age ≥ 35?',
        type: 'feature',
        position: { x: 0, y: 4, z: 0 },
        children: ['node_young', 'node_mature'],
        metadata: { threshold: 35, gini: 0.45, samples: 1200 }
      },
      {
        id: 'node_young',
        label: 'Annual Income ≥ $60k?',
        type: 'feature',
        position: { x: -5, y: 1.5, z: 0 },
        children: ['young_low_income', 'young_high_income'],
        parent: 'root',
        metadata: { threshold: 60000, gini: 0.38, samples: 720 }
      },
      {
        id: 'node_mature',
        label: 'Credit Score ≥ 700?',
        type: 'feature',
        position: { x: 5, y: 1.5, z: 0 },
        children: ['mature_poor_credit', 'mature_good_credit'],
        parent: 'root',
        metadata: { threshold: 700, gini: 0.32, samples: 480 }
      },
      {
        id: 'young_low_income',
        label: 'REJECT',
        type: 'leaf',
        position: { x: -7.5, y: -1.5, z: 0 },
        children: [],
        parent: 'node_young',
        metadata: { class: 'Rejected', confidence: 0.82, samples: 450 }
      },
      {
        id: 'young_high_income',
        label: 'APPROVE',
        type: 'leaf',
        position: { x: -2.5, y: -1.5, z: 0 },
        children: [],
        parent: 'node_young',
        metadata: { class: 'Approved', confidence: 0.89, samples: 270 }
      },
      {
        id: 'mature_poor_credit',
        label: 'REJECT',
        type: 'leaf',
        position: { x: 2.5, y: -1.5, z: 0 },
        children: [],
        parent: 'node_mature',
        metadata: { class: 'Rejected', confidence: 0.75, samples: 180 }
      },
      {
        id: 'mature_good_credit',
        label: 'APPROVE',
        type: 'leaf',
        position: { x: 7.5, y: -1.5, z: 0 },
        children: [],
        parent: 'node_mature',
        metadata: { class: 'Approved', confidence: 0.93, samples: 300 }
      }
    ];
    setNodes(defaultNodes);
  }, []);

  // Initialize Three.js scene
  useEffect(() => {
    if (!mountRef.current) return;

    // Scene setup with gradient background
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0f172a);
    sceneRef.current = scene;

    // Camera setup
    const camera = new THREE.PerspectiveCamera(
      75,
      mountRef.current.clientWidth / mountRef.current.clientHeight,
      0.1,
      1000
    );
    camera.position.set(0, 5, 10);
    camera.lookAt(0, 0, 0);
    cameraRef.current = camera;

    // Renderer setup with better quality
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(mountRef.current.clientWidth, mountRef.current.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    rendererRef.current = renderer;
    mountRef.current.appendChild(renderer.domElement);

    // OrbitControls setup with smoother settings
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.screenSpacePanning = false;
    controls.minDistance = 3;
    controls.maxDistance = 50;
    controls.maxPolarAngle = Math.PI;
    controls.autoRotate = false;
    controls.autoRotateSpeed = 0.5;
    controlsRef.current = controls;

    // Enhanced lighting setup
    const ambientLight = new THREE.AmbientLight(0x404040, 0.4);
    scene.add(ambientLight);

    const directionalLight = new THREE.DirectionalLight(0xffffff, 1);
    directionalLight.position.set(10, 10, 5);
    directionalLight.castShadow = true;
    directionalLight.shadow.mapSize.width = 2048;
    directionalLight.shadow.mapSize.height = 2048;
    directionalLight.shadow.camera.near = 0.5;
    directionalLight.shadow.camera.far = 50;
    scene.add(directionalLight);

    // Add rim lighting
    const rimLight = new THREE.DirectionalLight(0x6366f1, 0.5);
    rimLight.position.set(-10, 5, -5);
    scene.add(rimLight);

    // Raycaster and mouse
    raycasterRef.current = new THREE.Raycaster();
    mouseRef.current = new THREE.Vector2();

    // Animation loop
    const animate = () => {
      requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    // Initialize default tree
    initializeDefaultTree();

    // Handle window resize
    const handleResize = () => {
      if (!mountRef.current) return;
      camera.aspect = mountRef.current.clientWidth / mountRef.current.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(mountRef.current.clientWidth, mountRef.current.clientHeight);
    };
    window.addEventListener('resize', handleResize);

    // Cleanup
    return () => {
      window.removeEventListener('resize', handleResize);
      controls.dispose();
      if (mountRef.current && renderer.domElement) {
        mountRef.current.removeChild(renderer.domElement);
      }
      renderer.dispose();
    };
  }, [initializeDefaultTree]);

  // Create text sprite for labels with better styling
  const createTextSprite = useCallback((text: string, size: number = 64, isMetadata: boolean = false): THREE.Sprite => {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d')!;
    
    const textLength = text.length;
    canvas.width = Math.max(size * 4, textLength * size * 0.8);
    canvas.height = size;
    
    // Enhanced background styling
    if (isMetadata) {
      const gradient = context.createLinearGradient(0, 0, 0, canvas.height);
      gradient.addColorStop(0, 'rgba(15, 23, 42, 0.95)');
      gradient.addColorStop(1, 'rgba(30, 41, 59, 0.95)');
      context.fillStyle = gradient;
      context.fillRect(0, 0, canvas.width, canvas.height);
      
      context.strokeStyle = 'rgba(99, 102, 241, 0.5)';
      context.lineWidth = 2;
      context.strokeRect(1, 1, canvas.width - 2, canvas.height - 2);
    } else {
      const gradient = context.createLinearGradient(0, 0, 0, canvas.height);
      gradient.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
      gradient.addColorStop(1, 'rgba(248, 250, 252, 0.98)');
      context.fillStyle = gradient;
      context.fillRect(0, 0, canvas.width, canvas.height);
      
      context.strokeStyle = 'rgba(99, 102, 241, 0.3)';
      context.lineWidth = 2;
      context.strokeRect(1, 1, canvas.width - 2, canvas.height - 2);
    }
    
    // Enhanced text styling
    context.fillStyle = isMetadata ? '#e2e8f0' : '#1e293b';
    context.font = `${isMetadata ? 'normal' : 'bold'} ${size * 0.25}px 'Inter', system-ui, sans-serif`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(text, canvas.width / 2, canvas.height / 2);
    
    const texture = new THREE.CanvasTexture(canvas);
    const spriteMaterial = new THREE.SpriteMaterial({ map: texture });
    const sprite = new THREE.Sprite(spriteMaterial);
    
    if (isMetadata) {
      sprite.scale.set(canvas.width / 150, canvas.height / 150, 1);
    } else {
      sprite.scale.set(2.5, 0.6, 1);
    }
    
    return sprite;
  }, []);

  // Create enhanced node mesh with improved colors and effects
  const createNodeMesh = useCallback((node: TreeNode): THREE.Group => {
    const group = new THREE.Group();
    
    let geometry: THREE.BufferGeometry;
    let color: number;
    
    switch (node.type) {
      case 'feature':
        geometry = new THREE.SphereGeometry(0.6, 32, 32);
        color = 0x6366f1; // Indigo
        break;
      case 'split':
        geometry = new THREE.BoxGeometry(1.2, 1.2, 1.2);
        color = 0xf59e0b; // Amber
        break;
      case 'leaf':
        geometry = new THREE.ConeGeometry(0.6, 1.2, 8);
        color = node.metadata?.class === 'Approved' ? 0x10b981 : 0xef4444; // Green for approved, red for denied
        break;
      default:
        geometry = new THREE.SphereGeometry(0.6, 32, 32);
        color = 0x6366f1;
    }

    // Enhanced materials with better lighting response
    const material = new THREE.MeshPhongMaterial({ 
      color,
      transparent: true,
      opacity: 0.9,
      shininess: 100,
      specular: 0x444444
    });
    
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData = { nodeId: node.id };
    
    // Add glow effect for selected nodes
    if (selectedNode === node.id) {
      const glowGeometry = geometry.clone();
      const glowMaterial = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.3,
        side: THREE.BackSide
      });
      const glow = new THREE.Mesh(glowGeometry, glowMaterial);
      glow.scale.setScalar(1.2);
      group.add(glow);
    }
    
    group.add(mesh);
    
    // Add main label with better positioning
    const labelSprite = createTextSprite(node.label);
    labelSprite.position.set(0, 1.5, 0);
    group.add(labelSprite);
    
    // Add metadata display with improved spacing
    if (node.metadata) {
      const metadataLines: string[] = [];
      Object.entries(node.metadata).forEach(([key, value]) => {
        if (typeof value === 'number') {
          metadataLines.push(`${key}: ${value.toFixed(2)}`);
        } else {
          metadataLines.push(`${key}: ${value}`);
        }
      });
      
      metadataLines.forEach((line, index) => {
        const metaSprite = createTextSprite(line, 48, true);
        metaSprite.position.set(0, -1.8 - (index * 0.5), 0);
        group.add(metaSprite);
      });
    }
    
    group.position.set(node.position.x, node.position.y, node.position.z);
    group.userData = { nodeId: node.id };
    
    return group;
  }, [createTextSprite, selectedNode]);

  // Create enhanced connection lines
  const createConnection = useCallback((fromNode: TreeNode, toNode: TreeNode): THREE.Line => {
    const points = [
      new THREE.Vector3(fromNode.position.x, fromNode.position.y, fromNode.position.z),
      new THREE.Vector3(toNode.position.x, toNode.position.y, toNode.position.z)
    ];
    
    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    const material = new THREE.LineBasicMaterial({ 
      color: 0x64748b,
      linewidth: 4,
      transparent: true,
      opacity: 0.8
    });
    
    return new THREE.Line(geometry, material);
  }, []);

  // Update scene with nodes
  useEffect(() => {
    if (!sceneRef.current) return;

    // Clear existing nodes and connections
    nodeRefs.current.forEach(mesh => sceneRef.current!.remove(mesh));
    connectionRefs.current.forEach(line => sceneRef.current!.remove(line));
    nodeRefs.current.clear();
    connectionRefs.current.clear();

    // Add nodes
    nodes.forEach(node => {
      const group = createNodeMesh(node);
      sceneRef.current!.add(group);
      nodeRefs.current.set(node.id, group as any);
    });

    // Add connections
    nodes.forEach(node => {
      node.children.forEach(childId => {
        const childNode = nodes.find(n => n.id === childId);
        if (childNode) {
          const line = createConnection(node, childNode);
          sceneRef.current!.add(line);
          connectionRefs.current.set(`${node.id}-${childId}`, line);
        }
      });
    });
  }, [nodes, createNodeMesh, createConnection]);

  // Handle mouse events with improved controls integration
  const handleCanvasMouseDown = useCallback((event: MouseEvent) => {
    if (!cameraRef.current || !raycasterRef.current || !mouseRef.current || !rendererRef.current || !controlsRef.current) return;

    const rect = rendererRef.current.domElement.getBoundingClientRect();
    mouseRef.current.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    mouseRef.current.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    raycasterRef.current.setFromCamera(mouseRef.current, cameraRef.current);
    
    // Get all meshes from node groups
    const meshes: THREE.Object3D[] = [];
    nodeRefs.current.forEach(group => {
      group.children.forEach(child => {
        if (child instanceof THREE.Mesh) {
          meshes.push(child);
        }
      });
    });
    
    const intersects = raycasterRef.current.intersectObjects(meshes);

    if (intersects.length > 0) {
      const nodeId = intersects[0].object.userData.nodeId;
      console.log('Node clicked:', nodeId, 'isConnecting:', isConnecting);
      
      // Disable controls when interacting with nodes
      controlsRef.current.enabled = false;
      
      if (isConnecting) {
        if (!connectingFrom) {
          setConnectingFrom(nodeId);
          toast(`Selected ${nodes.find(n => n.id === nodeId)?.label}. Click another node to connect.`);
        } else if (connectingFrom !== nodeId) {
          // Create connection
          setNodes(prev => prev.map(node => 
            node.id === connectingFrom 
              ? { ...node, children: [...node.children, nodeId] }
              : node.id === nodeId
              ? { ...node, parent: connectingFrom }
              : node
          ));
          setIsConnecting(false);
          setConnectingFrom(null);
          toast("Connection created!");
        }
        // Re-enable controls after connection interaction
        controlsRef.current.enabled = true;
      } else {
        setSelectedNode(nodeId);
        setIsDragging(true);
      }
    } else {
      // Re-enable controls if clicking on empty space
      controlsRef.current.enabled = true;
    }
  }, [isConnecting, connectingFrom, nodes]);

  const handleCanvasMouseMove = useCallback((event: MouseEvent) => {
    if (!isDragging || !selectedNode || !cameraRef.current || !raycasterRef.current || !mouseRef.current || !rendererRef.current) return;

    const rect = rendererRef.current.domElement.getBoundingClientRect();
    mouseRef.current.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    mouseRef.current.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    raycasterRef.current.setFromCamera(mouseRef.current, cameraRef.current);
    
    // Project to a plane for dragging
    const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    const intersection = new THREE.Vector3();
    raycasterRef.current.ray.intersectPlane(plane, intersection);

    if (intersection) {
      setNodes(prev => prev.map(node => 
        node.id === selectedNode 
          ? { ...node, position: { x: intersection.x, y: intersection.y, z: intersection.z } }
          : node
      ));
    }
  }, [isDragging, selectedNode]);

  const handleCanvasMouseUp = useCallback(() => {
    setIsDragging(false);
    setSelectedNode(null);
    // Re-enable controls after dragging
    if (controlsRef.current) {
      controlsRef.current.enabled = true;
    }
  }, []);

  // Attach mouse events to canvas
  useEffect(() => {
    const canvas = rendererRef.current?.domElement;
    if (!canvas) return;

    canvas.addEventListener('mousedown', handleCanvasMouseDown);
    canvas.addEventListener('mousemove', handleCanvasMouseMove);
    canvas.addEventListener('mouseup', handleCanvasMouseUp);

    return () => {
      canvas.removeEventListener('mousedown', handleCanvasMouseDown);
      canvas.removeEventListener('mousemove', handleCanvasMouseMove);
      canvas.removeEventListener('mouseup', handleCanvasMouseUp);
    };
  }, [handleCanvasMouseDown, handleCanvasMouseMove, handleCanvasMouseUp]);

  // Add new node from template with better positioning
  const addNode = useCallback((template: NodeTemplate) => {
    const newNode: TreeNode = {
      id: `node_${Date.now()}`,
      label: `${template.label} ${nodes.length + 1}`,
      type: template.type,
      position: { 
        x: (Math.random() - 0.5) * 8, 
        y: (Math.random() - 0.5) * 6, 
        z: (Math.random() - 0.5) * 2 
      },
      children: [],
      metadata: template.type === 'feature' 
        ? { 
            threshold: Math.floor(Math.random() * 100) + 10, 
            gini: (Math.random() * 0.5).toFixed(3), 
            samples: Math.floor(Math.random() * 400) + 100 
          }
        : template.type === 'leaf'
        ? { 
            class: Math.random() > 0.5 ? 'Approved' : 'Rejected', 
            confidence: (0.6 + Math.random() * 0.4).toFixed(3), 
            samples: Math.floor(Math.random() * 150) + 50 
          }
        : { 
            condition: `Condition ${nodes.length + 1}`, 
            samples: Math.floor(Math.random() * 250) + 75 
          }
    };
    setNodes(prev => [...prev, newNode]);
    toast(`${template.label} added!`);
  }, [nodes]);

  // Delete node
  const deleteNode = useCallback((nodeId: string) => {
    setNodes(prev => {
      const newNodes = prev.filter(n => n.id !== nodeId);
      return newNodes.map(node => ({
        ...node,
        children: node.children.filter(id => id !== nodeId),
        parent: node.parent === nodeId ? undefined : node.parent
      }));
    });
    toast("Node deleted!");
  }, []);

  // Start editing node
  const startEditNode = useCallback((nodeId: string) => {
    const node = nodes.find(n => n.id === nodeId);
    if (node) {
      setEditingNode(nodeId);
      setEditLabel(node.label);
    }
  }, [nodes]);

  // Save node edit
  const saveNodeEdit = useCallback(() => {
    if (editingNode) {
      setNodes(prev => prev.map(node => 
        node.id === editingNode ? { ...node, label: editLabel } : node
      ));
      setEditingNode(null);
      setEditLabel('');
      toast("Node updated!");
    }
  }, [editingNode, editLabel]);

  // Clear all connections
  const clearConnections = useCallback(() => {
    setNodes(prev => prev.map(node => ({
      ...node,
      children: [],
      parent: undefined
    })));
    toast("All connections cleared!");
  }, []);

  // Reset camera view
  const resetView = useCallback(() => {
    if (cameraRef.current && controlsRef.current) {
      cameraRef.current.position.set(0, 5, 10);
      cameraRef.current.lookAt(0, 0, 0);
      controlsRef.current.reset();
    }
  }, []);

  return (
    <div className="flex h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900">
      {/* Enhanced Left Panel */}
      <div className="w-80 bg-white/95 backdrop-blur-sm border-r border-slate-200/20 shadow-2xl overflow-y-auto">
        <Card className="border-0 shadow-none bg-transparent">
          <CardHeader className="bg-gradient-to-r from-indigo-600 to-purple-600 text-white">
            <CardTitle className="text-xl font-bold flex items-center gap-2">
              <Trees className="w-6 h-6" />
              TreeLab 3D
            </CardTitle>
            <p className="text-indigo-100 text-sm">Interactive Decision Tree Builder</p>
          </CardHeader>
          <CardContent className="space-y-6 p-6">
            <div>
              <h3 className="font-semibold text-slate-900 mb-3 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-indigo-600" />
                Node Templates
              </h3>
              <div className="space-y-3">
                {nodeTemplates.map((template) => (
                  <div
                    key={template.type}
                    className="p-4 border border-slate-200 rounded-xl cursor-pointer hover:bg-gradient-to-r hover:from-indigo-50 hover:to-purple-50 hover:border-indigo-300 transition-all duration-200 transform hover:scale-105"
                    onClick={() => addNode(template)}
                  >
                    <div className="flex items-center space-x-3">
                      <div 
                        className="w-5 h-5 rounded-full shadow-lg" 
                        style={{ backgroundColor: template.color }}
                      />
                      <span className="font-medium text-slate-900">{template.label}</span>
                    </div>
                    <p className="text-xs text-slate-500 mt-2">{template.description}</p>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h3 className="font-semibold text-slate-900 mb-3 flex items-center gap-2">
                <Settings className="w-4 h-4 text-indigo-600" />
                Actions
              </h3>
              <div className="space-y-3">
                <Button
                  onClick={() => {
                    setIsConnecting(!isConnecting);
                    setConnectingFrom(null);
                    if (!isConnecting) {
                      toast("Connection mode activated! Click two nodes to connect them.");
                    } else {
                      toast("Connection mode deactivated.");
                    }
                  }}
                  variant={isConnecting ? "default" : "outline"}
                  className={`w-full justify-start ${
                    isConnecting 
                      ? 'bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700' 
                      : 'border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <Link className="w-4 h-4 mr-2" />
                  {isConnecting ? "Cancel Connect" : "Connect Nodes"}
                </Button>
                <Button
                  onClick={clearConnections}
                  variant="outline"
                  className="w-full justify-start border-slate-300 hover:bg-slate-50"
                >
                  <Unlink className="w-4 h-4 mr-2" />
                  Clear Connections
                </Button>
                <Button
                  onClick={resetView}
                  variant="outline"
                  className="w-full justify-start border-slate-300 hover:bg-slate-50"
                >
                  <RotateCcw className="w-4 h-4 mr-2" />
                  Reset View
                </Button>
                <Button
                  onClick={() => {
                    setNodes([]);
                    toast("Tree cleared!");
                  }}
                  variant="outline"
                  className="w-full justify-start border-red-300 text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="w-4 h-4 mr-2" />
                  Clear Tree
                </Button>
              </div>
            </div>

            {isConnecting && (
              <div className="p-4 bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 rounded-xl">
                <p className="text-sm text-blue-800 font-medium">
                  {connectingFrom ? 
                    `Selected: ${nodes.find(n => n.id === connectingFrom)?.label}. Click another node to connect.` :
                    "Click a node to start connection, then click another to connect them."
                  }
                </p>
              </div>
            )}

            <div>
              <h3 className="font-semibold text-slate-900 mb-3">Current Nodes</h3>
              <div className="space-y-2 max-h-40 overflow-y-auto">
                {nodes.map((node) => (
                  <div key={node.id} className="flex items-center justify-between p-3 bg-slate-50 rounded-lg border border-slate-200">
                    <div className="flex items-center space-x-3 flex-1 min-w-0">
                      <Badge 
                        variant="outline" 
                        className="text-xs border-slate-300"
                        style={{ borderColor: nodeTemplates.find(t => t.type === node.type)?.color }}
                      >
                        {node.type}
                      </Badge>
                      <span className="truncate text-sm font-medium text-slate-900">{node.label}</span>
                    </div>
                    <div className="flex space-x-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => startEditNode(node.id)}
                        className="h-7 w-7 p-0 hover:bg-slate-200"
                      >
                        <Edit3 className="w-3 h-3" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => deleteNode(node.id)}
                        className="h-7 w-7 p-0 text-red-500 hover:text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="w-3 h-3" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        {editingNode && (
          <Card className="m-6 border border-slate-200 shadow-lg">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold text-slate-900">Edit Node</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                <Input
                  value={editLabel}
                  onChange={(e) => setEditLabel(e.target.value)}
                  placeholder="Node label"
                  className="border-slate-300"
                />
                <div className="flex space-x-2">
                  <Button 
                    onClick={saveNodeEdit} 
                    size="sm" 
                    className="flex-1 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700"
                  >
                    Save
                  </Button>
                  <Button 
                    onClick={() => {
                      setEditingNode(null);
                      setEditLabel('');
                    }} 
                    variant="outline" 
                    size="sm" 
                    className="flex-1 border-slate-300"
                  >
                    Cancel
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Main 3D Canvas */}
      <div className="flex-1 relative">
        <div
          ref={mountRef}
          className="w-full h-full"
        />
        
        {/* Enhanced Overlay Instructions */}
        <div className="absolute top-6 right-6 bg-white/90 backdrop-blur-md rounded-xl p-6 shadow-xl max-w-sm border border-white/20">
          <h4 className="font-semibold text-slate-900 mb-3 flex items-center gap-2">
            <Settings className="w-4 h-4 text-indigo-600" />
            Controls
          </h4>
          <ul className="text-sm text-slate-600 space-y-2">
            <li className="flex items-start gap-2">
              <span className="w-2 h-2 bg-indigo-500 rounded-full mt-1.5 flex-shrink-0"></span>
              Left click + drag: Rotate camera
            </li>
            <li className="flex items-start gap-2">
              <span className="w-2 h-2 bg-indigo-500 rounded-full mt-1.5 flex-shrink-0"></span>
              Right click + drag: Pan camera
            </li>
            <li className="flex items-start gap-2">
              <span className="w-2 h-2 bg-indigo-500 rounded-full mt-1.5 flex-shrink-0"></span>
              Mouse wheel: Zoom in/out
            </li>
            <li className="flex items-start gap-2">
              <span className="w-2 h-2 bg-purple-500 rounded-full mt-1.5 flex-shrink-0"></span>
              Click nodes to drag/connect them
            </li>
            <li className="flex items-start gap-2">
              <span className="w-2 h-2 bg-purple-500 rounded-full mt-1.5 flex-shrink-0"></span>
              Use "Connect Nodes" mode to link nodes
            </li>
          </ul>
        </div>

        {/* Performance indicator */}
        <div className="absolute bottom-6 left-6 bg-black/20 backdrop-blur-sm rounded-lg px-3 py-2">
          <p className="text-white/80 text-xs font-medium">
            Nodes: {nodes.length} | Connections: {nodes.reduce((acc, node) => acc + node.children.length, 0)}
          </p>
        </div>
      </div>
    </div>
  );
};

export default TreeLab3D;
