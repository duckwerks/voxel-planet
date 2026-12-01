// Character selection orchestration; movement and physical identity remain external authorities.
const CharacterSelectionService = (() => {
  let selectionGeneration = 0;
    async function selectExplorerCharacter(characterId){
      const requestGeneration=++selectionGeneration;
      const requested=characterId==="trash-can"?"trash-can":characterId==="george"?"george":"original";
      if(requested==="trash-can"&&!trashCanExplorer){
        refreshExplorerSelectorUI();setStatus("LOADING TRASH-CAN ROBOT // KEEPING CURRENT CONTROLS");
        const loaded=await CharacterModelService.loadTrashCanExplorer();
        if(requestGeneration!==selectionGeneration)return false;
        if(!loaded){
          activeExplorerCharacter="original";CharacterVisualAttachmentService.restoreProceduralExplorerGun();refreshExplorerSelectorUI();
          if(georgeExplorer&&georgeExplorer.root)georgeExplorer.root.visible=false;
          if(trashCanExplorer&&trashCanExplorer.root)trashCanExplorer.root.visible=false;
          CharacterVisualAttachmentService.hideProceduralSuitMeshes(false);setStatus("TRASH-CAN LOAD FAILED // ORIGINAL SPACEMAN RESTORED",true);return false;
        }
      }
      if(requested==="george"&&!georgeExplorer){
        const loaded=await CharacterModelService.loadGeorgeExplorer();
        if(requestGeneration!==selectionGeneration)return false;
        if(!loaded){
          refreshExplorerSelectorUI();
          setStatus("GEORGE UNAVAILABLE // CURRENT EXPLORER KEPT",true);
          return false;
        }
      }
      if(requested==="george"&&(!georgeExplorer||!georgeExplorer.ready))return false;
      activeExplorerCharacter=requested;
      if(georgeExplorer&&georgeExplorer.root)georgeExplorer.root.visible=requested==="george";
      if(trashCanExplorer&&trashCanExplorer.root)trashCanExplorer.root.visible=requested==="trash-can";
      if(requested==="original"){
        CharacterVisualAttachmentService.restoreProceduralExplorerGun();CharacterVisualAttachmentService.hideProceduralSuitMeshes(false);
      }else{
        CharacterVisualAttachmentService.attachExplorerGunToImportedModel(requested==="george"?georgeExplorer&&georgeExplorer.root:trashCanExplorer&&trashCanExplorer.root);
        CharacterVisualAttachmentService.hideProceduralSuitMeshes(true);
      }
      refreshExplorerSelectorUI();
      setStatus(requested==="trash-can"?"TRASH-CAN ROBOT SELECTED // EXPLORER CONTROLS ONLINE":requested==="george"?"GEORGE-2077 SELECTED // EXPLORER CONTROLS ONLINE":"ORIGINAL SPACEMAN SELECTED // EXPLORER CONTROLS ONLINE");
      return true;
    }
  
  
  return Object.freeze({ selectExplorerCharacter });
})();
