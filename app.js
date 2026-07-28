(function () {
  const tabs = document.querySelectorAll(".tab-button");
  const panels = {
    "panel-1": document.getElementById("panel-1"),
    "panel-2": document.getElementById("panel-2"),
  };
  function activateTab(tabId) {
    tabs.forEach((btn) => {
      btn.classList.remove("active");
      btn.setAttribute("aria-selected", "false");
      btn.setAttribute("tabindex", "-1");
    });
    Object.values(panels).forEach((p) => {
      if (p) p.classList.remove("active-panel");
    });
    const selectedTab = document.getElementById(tabId);
    if (selectedTab) {
      selectedTab.classList.add("active");
      selectedTab.setAttribute("aria-selected", "true");
      selectedTab.setAttribute("tabindex", "0");
    }
    const panelId = tabId.replace("tab-", "panel-");
    const targetPanel = panels[panelId];
    if (targetPanel) targetPanel.classList.add("active-panel");
  }
  tabs.forEach((btn) => {
    btn.addEventListener("click", function (e) {
      const tabId = this.id;
      if (tabId) activateTab(tabId);
    });
  });
  activateTab("tab-1");

  function isFileSystemAccessSupported() {
    return "showDirectoryPicker" in window && "showOpenFilePicker" in window;
  }

  const targetDateInput = document.getElementById("targetDate");

  function setNowDate() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    const hours = String(now.getHours()).padStart(2, "0");
    const minutes = String(now.getMinutes()).padStart(2, "0");
    targetDateInput.value = `${year}-${month}-${day}T${hours}:${minutes}`;
  }

  setNowDate();

  setInterval(setNowDate, 5000);

  targetDateInput.addEventListener("focus", function () {
    if (!this.dataset.userEdited) {
      setNowDate();
    }
  });

  targetDateInput.addEventListener("change", function () {
    this.dataset.userEdited = "true";
  });

  targetDateInput.addEventListener("click", function (e) {
    if (e.detail === 2) {
      this.dataset.userEdited = "";
      setNowDate();
    }
  });

  let loadedFolderHandle = null;
  let subfolderStructure = [];
  let renameLogEl = document.getElementById("renameLog");
  const folderStatus = document.getElementById("folderStatus");
  const folderDetail = document.getElementById("folderDetail");
  const loadFolderBtn = document.getElementById("loadFolderBtn");
  const startRenameBtn = document.getElementById("startRenameBtn");
  const renameProgress = document.getElementById("renameProgress");

  function logRename(msg, type = "") {
    const entry = document.createElement("div");
    entry.className = `log-entry ${type}`;
    entry.textContent = msg;
    renameLogEl.appendChild(entry);
    renameLogEl.scrollTop = renameLogEl.scrollHeight;
  }

  function clearRenameLog() {
    renameLogEl.innerHTML = "";
    renameProgress.style.width = "0%";
  }

  async function loadFolderWithAPI() {
    if (!isFileSystemAccessSupported()) {
      alert(
        "Your browser does not support the File System Access API. Please use Chrome 86+ or Edge 86+.",
      );
      return;
    }

    try {
      const folderHandle = await window.showDirectoryPicker();
      loadedFolderHandle = folderHandle;

      subfolderStructure = [];
      let totalFiles = 0;

      async function scanEntries(handle, path = "") {
        const entries = [];
        for await (const entry of handle.values()) {
          entries.push(entry);
        }

        const dirs = [];
        const files = [];
        for (const entry of entries) {
          if (entry.kind === "directory") {
            dirs.push(entry);
          } else {
            files.push(entry);
          }
        }

        for (const dir of dirs) {
          const subPath = path ? `${path}/${dir.name}` : dir.name;
          const fileList = [];
          for await (const fileEntry of dir.values()) {
            if (fileEntry.kind === "file") {
              fileList.push({
                handle: fileEntry,
                name: fileEntry.name,
              });
              totalFiles++;
            }
          }
          subfolderStructure.push({
            handle: dir,
            name: dir.name,
            path: subPath,
            files: fileList,
          });
        }
      }

      await scanEntries(folderHandle);
      subfolderStructure.sort((a, b) => a.name.localeCompare(b.name));

      folderStatus.innerHTML = `<span class="material-symbols-outlined" style="font-size:1rem;">check_circle</span> ${subfolderStructure.length} subfolders`;
      folderDetail.innerHTML = `<strong>${folderHandle.name}</strong> · ${subfolderStructure.length} subfolders · ${totalFiles} total files`;
      clearRenameLog();
      logRename(
        `Loaded folder: "${folderHandle.name}" with ${subfolderStructure.length} subfolders`,
      );
      subfolderStructure.forEach((sf) => {
        logRename(`  └─ ${sf.name} (${sf.files.length} files)`);
      });
      startRenameBtn.disabled = false;

      window._renameState = {
        subfolders: subfolderStructure,
        currentIndex: 0,
        finished: false,
        totalSubfolders: subfolderStructure.length,
      };
    } catch (err) {
      if (err.name !== "AbortError" && err.name !== "SecurityError") {
        console.error("Error loading folder:", err);
        alert("Error loading folder: " + err.message);
      }
    }
  }

  function loadFolderLegacy() {
    const input = document.createElement("input");
    input.type = "file";
    input.webkitdirectory = true;
    input.multiple = true;
    input.onchange = function (e) {
      const files = Array.from(e.target.files);
      if (files.length === 0) {
        folderStatus.innerHTML = `<span class="material-symbols-outlined" style="font-size:1rem;">folder_off</span> No folder selected`;
        folderDetail.innerHTML = "No folder selected";
        subfolderStructure = [];
        startRenameBtn.disabled = true;
        return;
      }

      const map = new Map();
      files.forEach((file) => {
        const parts = file.webkitRelativePath.split("/");
        if (parts.length < 2) return;
        const subfolderPath = parts.slice(0, -1).join("/");
        const subfolderName = parts[parts.length - 2] || "unknown";
        if (!map.has(subfolderPath)) {
          map.set(subfolderPath, { name: subfolderName, files: [] });
        }
        map.get(subfolderPath).files.push(file);
      });

      subfolderStructure = Array.from(map.entries()).map(([path, data]) => ({
        path: path,
        name: data.name,
        files: data.files,
        isLegacy: true,
      }));
      subfolderStructure.sort((a, b) => a.name.localeCompare(b.name));

      const folderName = files[0].webkitRelativePath.split("/")[0] || "folder";
      const totalFiles = files.length;
      folderStatus.innerHTML = `<span class="material-symbols-outlined" style="font-size:1rem;">check_circle</span> ${subfolderStructure.length} subfolders`;
      folderDetail.innerHTML = `<strong>${folderName}</strong> · ${subfolderStructure.length} subfolders · ${totalFiles} total files (legacy mode)`;
      clearRenameLog();
      logRename(
        `Loaded folder: "${folderName}" with ${subfolderStructure.length} subfolders (legacy mode)`,
      );
      subfolderStructure.forEach((sf) => {
        logRename(`  └─ ${sf.name} (${sf.files.length} files)`);
      });
      startRenameBtn.disabled = false;
      window._renameState = {
        subfolders: subfolderStructure,
        currentIndex: 0,
        finished: false,
        totalSubfolders: subfolderStructure.length,
        isLegacy: true,
      };
    };
    input.click();
  }

  loadFolderBtn.addEventListener("click", function () {
    if (isFileSystemAccessSupported()) {
      loadFolderWithAPI();
    } else {
      loadFolderLegacy();
    }
  });

  async function performRename(state) {
    if (!state || state.subfolders.length === 0) {
      alert("No folder loaded. Please load a folder first.");
      return;
    }

    if (state.finished) {
      state.currentIndex = 0;
      state.finished = false;
      clearRenameLog();
      logRename("Restart rename process");
    }

    await processNextSubfolder(state);
  }

  async function processNextSubfolder(state) {
    if (state.currentIndex >= state.subfolders.length) {
      logRename("All subfolders processed!", "success");
      state.finished = true;
      startRenameBtn.disabled = false;
      renameProgress.style.width = "100%";
      return;
    }

    const sf = state.subfolders[state.currentIndex];
    const fileCount = sf.files.length;

    if (fileCount === 0) {
      logRename(`⏭Skipping "${sf.name}" (no files)`, "warning");
      state.currentIndex++;
      renameProgress.style.width = `${(state.currentIndex / state.totalSubfolders) * 100}%`;
      await processNextSubfolder(state);
      return;
    }

    const baseName = prompt(
      `Enter base name for subfolder: "${sf.name}" (${fileCount} files)`,
      sf.name,
    );
    if (baseName === null) {
      logRename(`Rename cancelled by user.`, "error");
      state.finished = true;
      startRenameBtn.disabled = false;
      return;
    }

    const cleanBase = baseName.trim() || "unnamed";
    logRename(`Renaming files in "${sf.name}" with base: "${cleanBase}"`);

    const sortedFiles = [...sf.files].sort((a, b) => {
      const nameA = a.name || a.file?.name || a;
      const nameB = b.name || b.file?.name || b;
      return String(nameA).localeCompare(String(nameB));
    });

    let renamedCount = 0;
    let errorCount = 0;

    for (let i = 0; i < sortedFiles.length; i++) {
      const fileEntry = sortedFiles[i];
      const fileName = fileEntry.name || fileEntry.file?.name || fileEntry;
      const fileHandle = fileEntry.handle;
      const ext = fileName.includes(".") ? "." + fileName.split(".").pop() : "";
      const seq = String(i).padStart(4, "0");
      const newName = `${cleanBase}${seq}${ext}`;

      try {
        if (state.isLegacy || !fileHandle) {
          logRename(
            `  ${fileName} → ${newName} (${state.isLegacy ? "legacy" : "no handle"} mode)`,
          );
          renamedCount++;
        } else {
          if (fileHandle && typeof fileHandle.move === "function") {
            try {
              const parentDir = await fileHandle.getParent();
              if (parentDir) {
                try {
                  await parentDir.getFileHandle(newName);
                  logRename(
                    `"${newName}" already exists, skipping ${fileName}`,
                    "warning",
                  );
                  errorCount++;
                  continue;
                } catch {
                  // Uhhh
                }
                await fileHandle.move(newName);
                logRename(`  ${fileName} → ${newName}`, "success");
                renamedCount++;
              } else {
                logRename(
                  `Cannot get parent directory for ${fileName}`,
                  "error",
                );
                errorCount++;
              }
            } catch (err) {
              logRename(`Error moving ${fileName}: ${err.message}`, "error");
              errorCount++;
            }
          } else {
            logRename(
              `Cannot rename ${fileName} - handle not available or move not supported`,
              "error",
            );
            errorCount++;
          }
        }
      } catch (err) {
        logRename(`Error renaming ${fileName}: ${err.message}`, "error");
        errorCount++;
      }
    }

    logRename(
      `Renamed ${renamedCount} files in "${sf.name}" (${errorCount} errors)`,
      renamedCount > 0 ? "success" : "error",
    );
    state.currentIndex++;
    renameProgress.style.width = `${(state.currentIndex / state.totalSubfolders) * 100}%`;

    setTimeout(() => {
      processNextSubfolder(state);
    }, 100);
  }

  async function processNextSubfolder(state) {
    if (state.currentIndex >= state.subfolders.length) {
      logRename("All subfolders processed!", "success");
      state.finished = true;
      startRenameBtn.disabled = false;
      renameProgress.style.width = "100%";
      return;
    }

    const sf = state.subfolders[state.currentIndex];
    const fileCount = sf.files.length;

    if (fileCount === 0) {
      logRename(`⏭Skipping "${sf.name}" (no files)`, "warning");
      state.currentIndex++;
      renameProgress.style.width = `${(state.currentIndex / state.totalSubfolders) * 100}%`;
      await processNextSubfolder(state);
      return;
    }

    const baseName = prompt(
      `Enter base name for subfolder: "${sf.name}" (${fileCount} files)`,
      sf.name,
    );
    if (baseName === null) {
      logRename(`Rename cancelled by user.`, "error");
      state.finished = true;
      startRenameBtn.disabled = false;
      return;
    }

    const cleanBase = baseName.trim() || "unnamed";
    logRename(`Renaming files in "${sf.name}" with base: "${cleanBase}"`);

    const sortedFiles = [...sf.files].sort((a, b) =>
      a.name.localeCompare(b.name),
    );
    let renamedCount = 0;
    let errorCount = 0;

    for (let i = 0; i < sortedFiles.length; i++) {
      const file = sortedFiles[i];
      const seq = String(i).padStart(4, "0");
      const ext = file.name.includes(".")
        ? "." + file.name.split(".").pop()
        : "";
      const newName = `${cleanBase}${seq}${ext}`;

      try {
        if (state.isLegacy) {
          logRename(`  ${file.name} → ${newName} (legacy mode)`);
          renamedCount++;
        } else {
          if (file.handle && typeof file.handle.move === "function") {
            const parentDir = await file.handle.getParent();
            if (parentDir) {
              try {
                await parentDir.getFileHandle(newName);
                logRename(
                  `"${newName}" already exists, skipping ${file.name}`,
                  "warning",
                );
                errorCount++;
                continue;
              } catch {
                // Lol
              }
              await file.handle.move(newName);
              logRename(`  ${file.name} → ${newName}`, "success");
              renamedCount++;
            } else {
              logRename(
                `Cannot get parent directory for ${file.name}`,
                "error",
              );
              errorCount++;
            }
          } else {
            logRename(
              `Cannot rename ${file.name} - handle not available`,
              "error",
            );
            errorCount++;
          }
        }
      } catch (err) {
        logRename(`Error renaming ${file.name}: ${err.message}`, "error");
        errorCount++;
      }
    }

    logRename(
      `Renamed ${renamedCount} files in "${sf.name}" (${errorCount} errors)`,
      renamedCount > 0 ? "success" : "error",
    );
    state.currentIndex++;
    renameProgress.style.width = `${(state.currentIndex / state.totalSubfolders) * 100}%`;

    setTimeout(() => {
      processNextSubfolder(state);
    }, 100);
  }

  startRenameBtn.addEventListener("click", function () {
    const state = window._renameState;
    if (state) {
      performRename(state);
    }
  });

  let loadedFileHandles = [];
  const fileCountBadge = document.getElementById("fileCountBadge");
  const fileDetail = document.getElementById("fileDetail");
  const loadFilesBtn = document.getElementById("loadFilesBtn");
  const startUpdateBtn = document.getElementById("startUpdateBtn");
  const generateScriptBtn = document.getElementById("generateScriptBtn");
  const downloadScriptBtn = document.getElementById("downloadScriptBtn");
  const updateLog = document.getElementById("updateLog");
  const updateProgress = document.getElementById("updateProgress");
  const updateCreation = document.getElementById("updateCreation");
  const updateModification = document.getElementById("updateModification");
  const updateAccess = document.getElementById("updateAccess");
  const scriptArea = document.getElementById("scriptArea");
  const scriptContent = document.getElementById("scriptContent");

  function logUpdate(msg, type = "") {
    const entry = document.createElement("div");
    entry.className = `log-entry ${type}`;
    entry.textContent = msg;
    updateLog.appendChild(entry);
    updateLog.scrollTop = updateLog.scrollHeight;
  }

  function clearUpdateLog() {
    updateLog.innerHTML = "";
    updateProgress.style.width = "0%";
    scriptArea.style.display = "none";
  }

  async function loadFilesWithAPI() {
    if (!isFileSystemAccessSupported()) {
      alert(
        "Your browser does not support the File System Access API. Please use Chrome 86+ or Edge 86+.",
      );
      return;
    }

    try {
      const fileHandles = await window.showOpenFilePicker({ multiple: true });
      loadedFileHandles = fileHandles;

      const files = [];
      for (const handle of fileHandles) {
        try {
          const file = await handle.getFile();
          files.push({
            handle,
            file,
            name: file.name,
            size: file.size,
            lastModified: file.lastModified,
            path: handle.name,
          });
        } catch (err) {
          console.error("Error reading file:", err);
        }
      }

      fileCountBadge.innerHTML = `<span class="material-symbols-outlined" style="font-size:1rem;">insert_drive_file</span> ${files.length} files`;
      fileDetail.innerHTML = `<strong>${files.length}</strong> file(s) loaded`;
      startUpdateBtn.disabled = false;
      generateScriptBtn.disabled = false;
      clearUpdateLog();
      logUpdate(`Loaded ${files.length} file(s):`);
      files.forEach((f, i) => {
        const size = (f.size / 1024).toFixed(1);
        const date = new Date(f.lastModified).toLocaleString();
        logUpdate(
          `  ${i + 1}. ${f.name} (${size} KB) - Last modified: ${date}`,
        );
      });

      window._updateState = { files, processed: false };
    } catch (err) {
      if (err.name !== "AbortError" && err.name !== "SecurityError") {
        console.error("Error loading files:", err);
        alert("Error loading files: " + err.message);
      }
    }
  }

  function loadFilesLegacy() {
    const input = document.createElement("input");
    input.type = "file";
    input.multiple = true;
    input.onchange = function (e) {
      const files = Array.from(e.target.files);
      if (files.length === 0) {
        loadedFileHandles = [];
        fileCountBadge.innerHTML = `<span class="material-symbols-outlined" style="font-size:1rem;">insert_drive_file</span> 0 files`;
        fileDetail.innerHTML = "No files loaded";
        startUpdateBtn.disabled = true;
        generateScriptBtn.disabled = true;
        clearUpdateLog();
        logUpdate("No files selected.");
        return;
      }

      const fileData = files.map((file) => ({
        file: file,
        name: file.name,
        size: file.size,
        lastModified: file.lastModified,
        isLegacy: true,
        path: file.name,
      }));

      fileCountBadge.innerHTML = `<span class="material-symbols-outlined" style="font-size:1rem;">insert_drive_file</span> ${files.length} files`;
      fileDetail.innerHTML = `<strong>${files.length}</strong> file(s) loaded (legacy mode)`;
      startUpdateBtn.disabled = false;
      generateScriptBtn.disabled = false;
      clearUpdateLog();
      logUpdate(`Loaded ${files.length} file(s) (legacy mode):`);
      fileData.forEach((f, i) => {
        const size = (f.size / 1024).toFixed(1);
        const date = new Date(f.lastModified).toLocaleString();
        logUpdate(`${i + 1}. ${f.name} (${size} KB) - Last modified: ${date}`);
      });

      window._updateState = {
        files: fileData,
        processed: false,
        isLegacy: true,
      };
    };
    input.click();
  }

  loadFilesBtn.addEventListener("click", function () {
    if (isFileSystemAccessSupported()) {
      loadFilesWithAPI();
    } else {
      loadFilesLegacy();
    }
  });

  async function performTheUpdate(state) {
    if (!state || state.files.length === 0) {
      alert("No files loaded. Please load files first.");
      return;
    }

    if (state.processed) {
      state.processed = false;
      clearUpdateLog();
      logUpdate("Restart the update");
    }

    const targetDateValue = targetDateInput.value;
    if (!targetDateValue) {
      alert("Please select a target date and time.");
      return;
    }
    const targetDate = new Date(targetDateValue);
    if (isNaN(targetDate.getTime())) {
      alert("Invalid date format.");
      return;
    }

    logUpdate(`The update to: ${targetDate.toLocaleString()}`);
    logUpdate(
      `Updating: ${updateCreation.checked ? "Creation ✓" : "Creation ✗"} | ${updateModification.checked ? "Modification ✓" : "Modification ✗"} | ${updateAccess.checked ? "Access ✓" : "Access ✗"}`,
    );

    let successCount = 0;
    let errorCount = 0;

    for (let i = 0; i < state.files.length; i++) {
      const fileData = state.files[i];
      const progress = ((i + 1) / state.files.length) * 100;
      updateProgress.style.width = `${progress}%`;

      try {
        if (state.isLegacy) {
          const oldDate = new Date(fileData.lastModified).toLocaleString();
          logUpdate(
            `${fileData.name} : ${oldDate} → ${targetDate.toLocaleString()} (legacy mode)`,
            "info",
          );
          successCount++;
        } else {
          // XD
          const handle = fileData.handle;
          if (!handle) {
            logUpdate(`No handle for ${fileData.name}`, "error");
            errorCount++;
            continue;
          }
          const file = await handle.getFile();
          const content = await file.arrayBuffer();
          const writable = await handle.createWritable({
            keepExistingData: true,
          });
          await writable.write(content);
          await writable.close();
          const updatedFile = await handle.getFile();
          const oldDate = new Date(fileData.lastModified).toLocaleString();
          const newDate = new Date(updatedFile.lastModified).toLocaleString();
          logUpdate(
            `${fileData.name} : ${oldDate} → ${newDate} (modification only)`,
            "success",
          );
          successCount++;
        }
      } catch (err) {
        logUpdate(`Error updating ${fileData.name}: ${err.message}`, "error");
        errorCount++;
      }
    }

    logUpdate(
      `The update completed: ${successCount} files (${errorCount} errors)`,
      successCount > 0 ? "success" : "error",
    );
    state.processed = true;
    startUpdateBtn.disabled = false;
    updateProgress.style.width = "100%";
  }

  startUpdateBtn.addEventListener("click", function () {
    const state = window._updateState;
    if (state) {
      performTheUpdate(state);
    }
  });

  function generateScript() {
    const state = window._updateState;
    if (!state || state.files.length === 0) {
      alert("No files loaded. Please load files first.");
      return;
    }

    const targetDateValue = targetDateInput.value;
    if (!targetDateValue) {
      alert("Please select a target date and time.");
      return;
    }
    const targetDate = new Date(targetDateValue);
    if (isNaN(targetDate.getTime())) {
      alert("Invalid date format.");
      return;
    }

    const doCreation = updateCreation.checked;
    const doModification = updateModification.checked;
    const doAccess = updateAccess.checked;

    if (!doCreation && !doModification && !doAccess) {
      alert("Please select at least one timestamp to update.");
      return;
    }

    let script = "# ===================================================\n";
    script +=
      "# File Timestamp Updater - Generated by Sillychillred's Utility Toolbox\n";
    script += "# Target date: " + targetDate.toLocaleString() + "\n";
    script += "# ===================================================\n\n";
    script += "# Run this script in PowerShell as Administrator\n";
    script +=
      "# To allow script execution: Set-ExecutionPolicy -ExecutionPolicy Bypass\n\n";

    script += '$targetDate = Get-Date "' + targetDate.toISOString() + '"\n';
    script += "$updateCreation = " + (doCreation ? "$true" : "$false") + "\n";
    script +=
      "$updateModification = " + (doModification ? "$true" : "$false") + "\n";
    script += "$updateAccess = " + (doAccess ? "$true" : "$false") + "\n\n";

    script += "# List of files (full paths needed)\n";
    script += "$files = @(\n";

    script +=
      "# Add the full paths of your files below, or place this script in the same folder as the files.\n";
    script +=
      '# Example: "$PSScriptRoot\\file1.txt", "$PSScriptRoot\\file2.png"\n';
    state.files.forEach((f, idx) => {
      const fileName = f.name;
      script += `  "$PSScriptRoot\\${fileName}"`;
      if (idx < state.files.length - 1) script += ",";
      script += "\n";
    });
    script += ")\n\n";

    script += "# Process each file\n";
    script += "foreach ($filePath in $files) {\n";
    script += "  if (-not (Test-Path $filePath)) {\n";
    script +=
      '    Write-Host "File not found: $filePath" -ForegroundColor Red\n';
    script += "    continue\n";
    script += "  }\n";
    script += "  try {\n";
    script += "    $file = Get-Item $filePath\n";
    script += "    if ($updateCreation) { $file.CreationTime = $targetDate }\n";
    script +=
      "    if ($updateModification) { $file.LastWriteTime = $targetDate }\n";
    script += "    if ($updateAccess) { $file.LastAccessTime = $targetDate }\n";
    script +=
      '    Write-Host "Updated: $($file.Name)" -ForegroundColor Green\n';
    script += "  } catch {\n";
    script +=
      '    Write-Host "Error updating $filePath : $($_.Exception.Message)" -ForegroundColor Red\n';
    script += "  }\n";
    script += "}\n";

    script += '\nWrite-Host "All files processed." -ForegroundColor Cyan\n';
    script += 'Read-Host "Press Enter to exit"';

    scriptContent.textContent = script;
    scriptArea.style.display = "block";

    downloadScriptBtn.onclick = function () {
      const blob = new Blob([script], { type: "text/plain" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "UpdateFileTimestamps.ps1";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    };
  }

  generateScriptBtn.addEventListener("click", generateScript);

  startRenameBtn.disabled = true;
  startUpdateBtn.disabled = true;
  generateScriptBtn.disabled = true;

  clearRenameLog();
  logRename("Load a folder to begin renaming.");
  clearUpdateLog();
  logUpdate("Load files to update creation time.");

  if (!isFileSystemAccessSupported()) {
    const warning = document.createElement("div");
    warning.className = "warning-banner";
    warning.innerHTML = `<span class="material-symbols-outlined" style="font-size:1.2rem;">warning</span> Your browser does not support the File System Access API. File operations will be using legacy mode. Please use Chrome 86+ or Edge 86+ for full functionality.`;
    document.querySelector(".md3-card").prepend(warning);
  }
})();
