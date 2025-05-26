import React, { useRef, useEffect, useState, useCallback } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three-stdlib';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Trash2, RotateCcw, Edit3, Link, Unlink } from 'lucide-react';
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
  { type: 'feature', label: 'Feature Node', color: '#3b82f6', description: 'Decision feature' },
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

  // Initialize default tree with metadata
  const initializeDefaultTree = useCallback(() => {
    const defaultNodes: TreeNode[] = [
      {
        id: 'root',
        label: 'Age > 30?',
        type: 'feature',
        position: { x: 0, y: 2, z: 0 },
        children: ['left1', 'right1'],
        metadata: { threshold: 30, gini: 0.42, samples: 1000 }
      },
      {
        id: 'left1',
        label: 'Income > 50k?',
        type: 'feature',
        position: { x: -3, y: 0, z: 0 },
        children: ['left2', 'right2'],
        parent: 'root',
        metadata: { threshold: 50000, gini: 0.35, samples: 650 }
      },
      {
        id: 'right1',
        label: 'Experience > 5?',
        type: 'feature',
        position: { x: 3, y: 0, z: 0 },
        children: ['left3', 'right3'],
        parent: 'root',
        metadata: { threshold: 5, gini: 0.28, samples: 350 }
      },
      {
        id: 'left2',
        label: 'Approved',
        type: 'leaf',
        position: { x: -4.5, y: -2, z: 0 },
        children: [],
        parent: 'left1',
        metadata: { class: 'Approved', confidence: 0.85, samples: 400 }
      },
      {
        id: 'right2',
        label: 'Denied',
        type: 'leaf',
        position: { x: -1.5, y: -2, z: 0 },
        children: [],
        parent: 'left1',
        metadata: { class: 'Denied', confidence: 0.72, samples: 250 }
      },
      {
        id: 'left3',
        label: 'Approved',
        type: 'leaf',
        position: { x: 1.5, y: -2, z: 0 },
        children: [],
        parent: 'right1',
        metadata: { class: 'Approved', confidence: 0.91, samples: 200 }
      },
      {
        id: 'right3',
        label: 'Denied',
        type: 'leaf',
        position: { x: 4.5, y: -2, z: 0 },
        children: [],
        parent: 'right1',
        metadata: { class: 'Denied', confidence: 0.68, samples: 150 }
      }
    ];
    setNodes(defaultNodes);
  }, []);

  // Initialize Three.js scene
  useEffect(() => {
    if (!mountRef.current) return;

    // Scene setup
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf8fafc);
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

    // Renderer setup
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(mountRef.current.clientWidth, mountRef.current.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    rendererRef.current = renderer;
    mountRef.current.appendChild(renderer.domElement);

    // OrbitControls setup
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.screenSpacePanning = false;
    controls.minDistance = 3;
    controls.maxDistance = 50;
    controls.maxPolarAngle = Math.PI;
    controlsRef.current = controls;

    // Lighting
    const ambientLight = new THREE.AmbientLight(0x404040, 0.6);
    scene.add(ambientLight);

    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
    directionalLight.position.set(10, 10, 5);
    directionalLight.castShadow = true;
    directionalLight.shadow.mapSize.width = 2048;
    directionalLight.shadow.mapSize.height = 2048;
    scene.add(directionalLight);

    // Raycaster and mouse
    raycasterRef.current = new THREE.Raycaster();
    mouseRef.current = new THREE.Vector2();

    // Animation loop
    const animate = () => {
      requestAnimationFrame(animate);
      controls.update(); // Update controls for damping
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

  // Create text sprite for labels with better visibility
  const createTextSprite = useCallback((text: string, size: number = 64, isMetadata: boolean = false): THREE.Sprite => {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d')!;
    
    // Adjust canvas size based on text length and type
    const textLength = text.length;
    canvas.width = Math.max(size * 4, textLength * size * 0.8);
    canvas.height = size;
    
    // Background with better contrast for metadata
    if (isMetadata) {
      context.fillStyle = 'rgba(0, 0, 0, 0.8)';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.strokeStyle = 'rgba(255, 255, 255, 0.3)';
    } else {
      context.fillStyle = 'rgba(255, 255, 255, 0.95)';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.strokeStyle = 'rgba(0, 0, 0, 0.2)';
    }
    context.strokeRect(0, 0, canvas.width, canvas.height);
    
    // Text color
    context.fillStyle = isMetadata ? '#ffffff' : '#333333';
    context.font = `${size * 0.25}px Arial`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(text, canvas.width / 2, canvas.height / 2);
    
    const texture = new THREE.CanvasTexture(canvas);
    const spriteMaterial = new THREE.SpriteMaterial({ map: texture });
    const sprite = new THREE.Sprite(spriteMaterial);
    
    // Better scaling for metadata
    if (isMetadata) {
      sprite.scale.set(canvas.width / 200, canvas.height / 200, 1);
    } else {
      sprite.scale.set(2, 0.5, 1);
    }
    
    return sprite;
  }, []);

  // Create node mesh with improved metadata display
  const createNodeMesh = useCallback((node: TreeNode): THREE.Group => {
    const group = new THREE.Group();
    
    let geometry: THREE.BufferGeometry;
    
    switch (node.type) {
      case 'feature':
        geometry = new THREE.SphereGeometry(0.5, 32, 32);
        break;
      case 'split':
        geometry = new THREE.BoxGeometry(1, 1, 1);
        break;
      case 'leaf':
        geometry = new THREE.ConeGeometry(0.5, 1, 8);
        break;
      default:
        geometry = new THREE.SphereGeometry(0.5, 32, 32);
    }

    const color = node.type === 'feature' ? 0x3b82f6 : 
                  node.type === 'split' ? 0xf59e0b : 0x10b981;
    
    const material = new THREE.MeshPhongMaterial({ 
      color,
      transparent: true,
      opacity: 0.9
    });
    
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData = { nodeId: node.id };
    group.add(mesh);
    
    // Add main label
    const labelSprite = createTextSprite(node.label);
    labelSprite.position.set(0, 1.2, 0);
    group.add(labelSprite);
    
    // Add metadata display with improved positioning and visibility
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
        metaSprite.position.set(0, -1.5 - (index * 0.4), 0);
        group.add(metaSprite);
      });
    }
    
    group.position.set(node.position.x, node.position.y, node.position.z);
    group.userData = { nodeId: node.id };
    
    return group;
  }, [createTextSprite]);

  // Create connection line
  const createConnection = useCallback((fromNode: TreeNode, toNode: TreeNode): THREE.Line => {
    const geometry = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(fromNode.position.x, fromNode.position.y, fromNode.position.z),
      new THREE.Vector3(toNode.position.x, toNode.position.y, toNode.position.z)
    ]);
    
    const material = new THREE.LineBasicMaterial({ color: 0x64748b, linewidth: 3 });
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

  // Add new node from template
  const addNode = useCallback((template: NodeTemplate) => {
    const newNode: TreeNode = {
      id: `node_${Date.now()}`,
      label: template.label,
      type: template.type,
      position: { x: Math.random() * 4 - 2, y: Math.random() * 4 - 2, z: 0 },
      children: [],
      metadata: template.type === 'feature' 
        ? { threshold: Math.floor(Math.random() * 100), gini: Math.random().toFixed(2), samples: Math.floor(Math.random() * 500) + 100 }
        : template.type === 'leaf'
        ? { class: 'New', confidence: Math.random().toFixed(2), samples: Math.floor(Math.random() * 200) + 50 }
        : { condition: 'New Split', samples: Math.floor(Math.random() * 300) + 75 }
    };
    setNodes(prev => [...prev, newNode]);
    toast(`${template.label} added!`);
  }, []);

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
    <div className="flex h-screen bg-gray-50">
      {/* Left Panel - Node Templates */}
      <div className="w-80 bg-white border-r border-gray-200 p-4 overflow-y-auto">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg font-semibold text-gray-900">
              TreeLab 3D
            </CardTitle>
            <p className="text-sm text-gray-600">Interactive Decision Tree Builder</p>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <h3 className="font-medium text-gray-900 mb-2">Node Templates</h3>
              <div className="space-y-2">
                {nodeTemplates.map((template) => (
                  <div
                    key={template.type}
                    className="p-3 border border-gray-200 rounded-lg cursor-pointer hover:bg-gray-50 transition-colors"
                    onClick={() => addNode(template)}
                  >
                    <div className="flex items-center space-x-2">
                      <div 
                        className="w-4 h-4 rounded-full" 
                        style={{ backgroundColor: template.color }}
                      />
                      <span className="font-medium text-sm">{template.label}</span>
                    </div>
                    <p className="text-xs text-gray-500 mt-1">{template.description}</p>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h3 className="font-medium text-gray-900 mb-2">Actions</h3>
              <div className="space-y-2">
                <Button
                  onClick={() => {
                    console.log('Connect button clicked, current state:', isConnecting);
                    setIsConnecting(!isConnecting);
                    setConnectingFrom(null);
                    if (!isConnecting) {
                      toast("Connection mode activated! Click two nodes to connect them.");
                    } else {
                      toast("Connection mode deactivated.");
                    }
                  }}
                  variant={isConnecting ? "default" : "outline"}
                  className="w-full text-sm"
                >
                  <Link className="w-4 h-4 mr-2" />
                  {isConnecting ? "Cancel Connect" : "Connect Nodes"}
                </Button>
                <Button
                  onClick={clearConnections}
                  variant="outline"
                  className="w-full text-sm"
                >
                  <Unlink className="w-4 h-4 mr-2" />
                  Clear Connections
                </Button>
                <Button
                  onClick={resetView}
                  variant="outline"
                  className="w-full text-sm"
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
                  className="w-full text-sm"
                >
                  Clear Tree
                </Button>
              </div>
            </div>

            {isConnecting && (
              <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg">
                <p className="text-sm text-blue-800 font-medium">
                  {connectingFrom ? 
                    `Selected: ${nodes.find(n => n.id === connectingFrom)?.label}. Click another node to connect.` :
                    "Click a node to start connection, then click another to connect them."
                  }
                </p>
              </div>
            )}

            <div>
              <h3 className="font-medium text-gray-900 mb-2">Current Nodes</h3>
              <div className="space-y-1 max-h-40 overflow-y-auto">
                {nodes.map((node) => (
                  <div key={node.id} className="flex items-center justify-between p-2 bg-gray-50 rounded text-xs">
                    <div className="flex items-center space-x-2 flex-1 min-w-0">
                      <Badge variant="outline" className="text-xs">
                        {node.type}
                      </Badge>
                      <span className="truncate">{node.label}</span>
                    </div>
                    <div className="flex space-x-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => startEditNode(node.id)}
                        className="h-6 w-6 p-0"
                      >
                        <Edit3 className="w-3 h-3" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => deleteNode(node.id)}
                        className="h-6 w-6 p-0 text-red-500 hover:text-red-700"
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
          <Card className="mt-4">
            <CardHeader>
              <CardTitle className="text-sm">Edit Node</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                <Input
                  value={editLabel}
                  onChange={(e) => setEditLabel(e.target.value)}
                  placeholder="Node label"
                  className="text-sm"
                />
                <div className="flex space-x-2">
                  <Button onClick={saveNodeEdit} size="sm" className="flex-1">
                    Save
                  </Button>
                  <Button 
                    onClick={() => {
                      setEditingNode(null);
                      setEditLabel('');
                    }} 
                    variant="outline" 
                    size="sm" 
                    className="flex-1"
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
        
        {/* Overlay Instructions */}
        <div className="absolute top-4 right-4 bg-white/90 backdrop-blur-sm rounded-lg p-4 shadow-lg max-w-xs">
          <h4 className="font-medium text-gray-900 mb-2">Controls</h4>
          <ul className="text-xs text-gray-600 space-y-1">
            <li>• Left click + drag: Rotate camera</li>
            <li>• Right click + drag: Pan camera</li>
            <li>• Mouse wheel: Zoom in/out</li>
            <li>• Click nodes to drag/connect them</li>
            <li>• Use "Connect Nodes" mode to link nodes</li>
            <li>• Edit nodes from the sidebar</li>
          </ul>
        </div>
      </div>
    </div>
  );
};

export default TreeLab3D;
