import { useEffect, useRef } from 'react';
import { AtlasViewer, type ViewerStateInput } from '../engine/AtlasViewer';
import type { JointRecord, LayerId, ModelManifest } from '../types/anatomy';

interface Props {
  manifest: ModelManifest;
  joints: JointRecord[];
  state: ViewerStateInput;
  viewerRef: React.MutableRefObject<AtlasViewer | null>;
  onSelectMesh: (nodeName: string) => void;
  onSelectJoint: (jointId: string) => void;
  onLoadingChange: (layers: LayerId[]) => void;
  onProgress?: (layer: LayerId, ratio: number | null) => void;
  onError: (message: string, layer?: LayerId) => void;
  onMetrics?: (metrics: { fps: number; loadedLayers: LayerId[]; drawCalls: number }) => void;
}

export function SceneCanvas({
  manifest,
  joints,
  state,
  viewerRef,
  onSelectMesh,
  onSelectJoint,
  onLoadingChange,
  onProgress,
  onError,
  onMetrics
}: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const callbacksRef = useRef({ onSelectMesh, onSelectJoint, onLoadingChange, onProgress, onError, onMetrics });
  callbacksRef.current = { onSelectMesh, onSelectJoint, onLoadingChange, onProgress, onError, onMetrics };

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;

    const viewer = new AtlasViewer(el, manifest, joints, {
      onSelectMesh: (n) => callbacksRef.current.onSelectMesh(n),
      onSelectJoint: (j) => callbacksRef.current.onSelectJoint(j),
      onLoadingChange: (l) => callbacksRef.current.onLoadingChange(l),
      onProgress: (l, r) => callbacksRef.current.onProgress?.(l, r),
      onError: (m, l) => callbacksRef.current.onError(m, l),
      onMetrics: (mt) => callbacksRef.current.onMetrics?.(mt)
    });
    viewerRef.current = viewer;

    return () => {
      viewer.dispose();
      viewerRef.current = null;
    };
  }, [manifest]);

  useEffect(() => {
    viewerRef.current?.setJoints(joints);
  }, [joints, viewerRef]);

  useEffect(() => {
    viewerRef.current?.applyState(state);
  }, [state, viewerRef]);

  return <div ref={hostRef} className="scene-canvas" />;
}
