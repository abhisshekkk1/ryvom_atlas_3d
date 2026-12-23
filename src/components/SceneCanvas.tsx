import { useEffect, useRef } from 'react';
import type { AtlasViewer, ViewerStateInput } from '../engine/AtlasViewer';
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
  onError
}: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const callbacksRef = useRef({ onSelectMesh, onSelectJoint, onLoadingChange, onProgress, onError });
  const stateRef = useRef(state);
  stateRef.current = state;
  const jointsRef = useRef(joints);
  jointsRef.current = joints;
  callbacksRef.current = { onSelectMesh, onSelectJoint, onLoadingChange, onProgress, onError };

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    let viewer: AtlasViewer | null = null;
    let cancelled = false;
    // Three.js loads after the shell paints; the UI is interactive first.
    void import('../engine/AtlasViewer').then(({ AtlasViewer: Viewer }) => {
      if (cancelled) return;
      try {
      viewer = new Viewer(el, manifest, jointsRef.current, {
      onSelectMesh: (n) => callbacksRef.current.onSelectMesh(n),
      onSelectJoint: (j) => callbacksRef.current.onSelectJoint(j),
      onLoadingChange: (l) => callbacksRef.current.onLoadingChange(l),
      onProgress: (l, r) => callbacksRef.current.onProgress?.(l, r),
        onError: (m, l) => callbacksRef.current.onError(m, l)
      });
      viewerRef.current = viewer;
      viewer.applyState(stateRef.current);
      } catch {
        // WebGL unavailable / context creation failed: show a clear
        // fallback instead of a silent blank canvas.
        callbacksRef.current.onError(
          '3D could not start on this device (WebGL unavailable). Try a recent browser with hardware acceleration on.'
        );
      }
    }).catch(() => {
      if (!cancelled) {
        callbacksRef.current.onError('3D viewer failed to load. Check your connection and retry.');
      }
    });

    return () => {
      cancelled = true;
      viewer?.dispose();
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
