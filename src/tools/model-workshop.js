  // ============================================================
  // LOCAL GLB MODEL WORKSHOP
  // User-selected GLB files are parsed locally in this browser.
  // No upload, server, or external model URL is required.
  // ============================================================

  function disposeWorkshopObject(object) {
    if (!object) return;
    // Keep model resource ownership and instance bookkeeping in one place.
    disposeModularModelObject(object);
  }

  function createWorkshopControl(labelText, input) {
    const wrap = document.createElement("label");
    Object.assign(wrap.style, {display:"flex",flexDirection:"column",gap:"3px",font:"10px monospace",color:"#c5e1df",minWidth:"70px",flex:"1 1 70px"});
    const label = document.createElement("span");
    label.textContent = labelText;
    Object.assign(input.style,{boxSizing:"border-box",width:"100%",padding:"7px",border:"1px solid rgba(129,178,190,.45)",borderRadius:"4px",background:"#101d2b",color:"#f0f5f8",font:"12px monospace"});
    wrap.append(label,input);
    return wrap;
  }

  function createWorkshopButton(label, primary) {
    const button=document.createElement("button");
    button.type="button";
    button.textContent=label;
    Object.assign(button.style,{
      padding:"9px 11px",border:"1px solid "+(primary?"#e5b86b":"rgba(129,178,190,.5)"),
      borderRadius:"4px",background:primary?"#6b4c22":"#172a39",
      color:"#fff1d2",font:"bold 10px monospace",cursor:"pointer"
    });
    return button;
  }

  function createModelWorkshop() {
    if (modelWorkshopButton || !actionButtons) return;
    modelWorkshopButton=createWorkshopButton("MODEL WORKSHOP",false);
    modelWorkshopButton.addEventListener("click",()=> {
      if(modelWorkshopPanel) modelWorkshopPanel.style.display=modelWorkshopPanel.style.display==="none"?"block":"none";
    });
    placeTopAction(modelWorkshopButton);

    const panel=document.createElement("section");
    modelWorkshopPanel=panel;
    Object.assign(panel.style,{
      position:"absolute",top:"66px",right:"12px",width:"min(390px,calc(100% - 24px))",
      maxHeight:"calc(100% - 90px)",overflowY:"auto",boxSizing:"border-box",
      padding:"13px",border:"1px solid rgba(129,178,190,.55)",borderRadius:"7px",
      background:"rgba(5,14,24,.96)",color:"#e7f1f5",font:"11px/1.4 monospace",
      zIndex:"120",pointerEvents:"auto",boxShadow:"0 8px 30px rgba(0,0,0,.45)",display:"none"
    });
    const heading=document.createElement("div");
    heading.textContent="KEPLER REACH // MODEL WORKSHOP";
    Object.assign(heading.style,{font:"bold 12px monospace",color:"#ffe0a6",marginBottom:"7px"});
    panel.appendChild(heading);
    const intro=document.createElement("p");
    intro.textContent="Import a .GLB from your device. It is parsed locally; no upload or server is used. The procedural ship remains as a fallback until you apply a model.";
    Object.assign(intro.style,{margin:"0 0 10px",color:"#b8cbd4"});
    panel.appendChild(intro);

    const file=document.createElement("input");
    file.type="file";file.accept=".glb,model/gltf-binary";
    Object.assign(file.style,{display:"block",width:"100%",boxSizing:"border-box",font:"10px monospace",color:"#dce8ed",marginBottom:"10px"});
    panel.appendChild(file);

    const controls=document.createElement("div");
    Object.assign(controls.style,{display:"flex",gap:"7px",flexWrap:"wrap",marginBottom:"9px"});
    const sizeInput=document.createElement("input");sizeInput.type="number";sizeInput.min="1";sizeInput.max="200";sizeInput.step="1";sizeInput.value="18";
    const rx=document.createElement("input");rx.type="number";rx.step="5";rx.value="0";
    const ry=document.createElement("input");ry.type="number";ry.step="5";ry.value="0";
    const rz=document.createElement("input");rz.type="number";rz.step="5";rz.value="0";
    controls.append(
      createWorkshopControl("LENGTH / SIZE",sizeInput),
      createWorkshopControl("ROTATE X °",rx),
      createWorkshopControl("ROTATE Y °",ry),
      createWorkshopControl("ROTATE Z °",rz)
    );
    panel.appendChild(controls);

    const status=document.createElement("div");
    modelWorkshopStatus=status;
    status.textContent="No model loaded. Choose spaceship-one.glb to begin.";
    Object.assign(status.style,{padding:"8px",marginBottom:"9px",background:"rgba(40,65,77,.45)",borderRadius:"4px",color:"#c5e1df",overflowWrap:"anywhere"});
    panel.appendChild(status);

    const actions=document.createElement("div");
    Object.assign(actions.style,{display:"flex",gap:"7px",flexWrap:"wrap"});
    const apply=createWorkshopButton("APPLY AS PLAYER SHIP",true);
    const remove=createWorkshopButton("REMOVE PREVIEW",false);
    const close=createWorkshopButton("CLOSE",false);
    actions.append(apply,remove,close);
    panel.appendChild(actions);
    root.appendChild(panel);

    modelWorkshopInputs={size:sizeInput,rx,ry,rz};

    function updatePreviewTransform() {
      if(!modelWorkshopPreview)return;
      const size=Math.max(1,Math.min(200,Number(sizeInput.value)||18));
      modelWorkshopPreview.scale.setScalar(size/18);
      modelWorkshopPreview.rotation.set(
        THREE.MathUtils.degToRad(Number(rx.value)||0),
        THREE.MathUtils.degToRad(Number(ry.value)||0),
        THREE.MathUtils.degToRad(Number(rz.value)||0)
      );
    }
    [sizeInput,rx,ry,rz].forEach(input=>input.addEventListener("input",updatePreviewTransform));

    let importGeneration=0;
    file.addEventListener("change",async()=>{
      const selected=file.files&&file.files[0];
      if(!selected)return;
      const generation=++importGeneration;
      if(!/\.glb$/i.test(selected.name)){
        status.textContent="Please choose a binary .GLB file. External .gltf sidecar assets are not supported by this local importer.";
        file.value="";
        return;
      }
      status.textContent="Loading "+selected.name+" …";
      let importedScene=null;
      let candidate=null;
      try{
        const loader=await getGLTFLoader();
        const buffer=await selected.arrayBuffer();
        const gltf=await new Promise((resolve,reject)=>{
          loader.parse(buffer,"",resolve,reject);
        });
        importedScene=gltf&&gltf.scene;
        if(destroyed)throw new Error("Kepler Reach was closed during import.");
        if(!gltf||!gltf.scene)throw new Error("The selected GLB has no scene.");
        if(generation!==importGeneration){
          if(importedScene)disposeWorkshopObject(importedScene);
          importedScene=null;
          return;
        }
        const spec={
          id:"local-player-ship-"+Date.now(),
          url:"local-file://"+encodeURIComponent(selected.name),
          targetSize:18,center:true,rotation:[0,0,0],
          license:"User supplied; verify source license",
          attribution:"Imported locally by the player"
        };
        candidate=normalizeModularModel(gltf.scene,spec);
        candidate.userData.animations=Array.isArray(gltf.animations)?gltf.animations:[];
        const bounds=new THREE.Box3().setFromObject(candidate);
        const dimensions=new THREE.Vector3();bounds.getSize(dimensions);
        candidate.position.copy(ship.position).add(new THREE.Vector3(24,0,0));
        scene.add(candidate);
        if(destroyed||generation!==importGeneration){
          disposeWorkshopObject(candidate);
          candidate=null;
          return;
        }
        const previousPreview=modelWorkshopPreview;
        modelWorkshopPreview=candidate;
        candidate=null;
        try{
          updatePreviewTransform();
        }catch(transformError){
          candidate=modelWorkshopPreview;
          modelWorkshopPreview=previousPreview;
          throw transformError;
        }
        if(previousPreview)disposeWorkshopObject(previousPreview);
        status.textContent="PREVIEW READY: "+selected.name+" // normalized size "+dimensions.x.toFixed(1)+" × "+dimensions.y.toFixed(1)+" × "+dimensions.z.toFixed(1)+" units. Adjust orientation/size, then apply.";
      }catch(error){
        if(candidate)disposeWorkshopObject(candidate);
        else if(importedScene)disposeWorkshopObject(importedScene);
        if(generation===importGeneration){
          status.textContent="IMPORT FAILED: "+(error&&error.message?error.message:String(error));
          console.error("[Kepler Reach] Local GLB import failed:",error);
        }
      }
    });

    apply.addEventListener("click",()=>{
      if(!modelWorkshopPreview){status.textContent="Choose a GLB and wait for the preview to finish loading first.";return;}
      const replacement=modelWorkshopPreview;
      const previous=activeShipModel;
      replacement.position.set(0,0,0);
      // Commit the new visual first. The vehicle root and its physics identity
      // remain untouched; the previous visual is released only after attach.
      shipVisualRoot.add(replacement);
      activeShipModel=replacement;
      modelWorkshopPreview=null;
      if(shipProceduralVisual)shipProceduralVisual.visible=false;
      if(previous&&previous!==replacement)disposeWorkshopObject(previous);
      status.textContent="APPLIED. The imported GLB is now the player spacecraft for this session. The original flight, landing and camera root remains unchanged.";
      setStatus("PLAYER SPACECRAFT MODEL APPLIED");
    });

    remove.addEventListener("click",()=>{
      if(modelWorkshopPreview)disposeWorkshopObject(modelWorkshopPreview);
      modelWorkshopPreview=null;
      status.textContent="Preview removed. The current player ship is unchanged.";
    });
    close.addEventListener("click",()=>{panel.style.display="none";});
  }

