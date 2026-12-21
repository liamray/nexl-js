import {AfterViewInit, Component, ViewChild} from '@angular/core';
import {jqxTabsComponent} from "jqwidgets-scripts/jqwidgets-ts/angular_jqxtabs";
import {HttpRequestService} from "../../services/http.requests.service";
import {GlobalComponentsService} from "../../services/global-components.service";
import {MESSAGE_TYPE, MessageService} from "../../services/message.service";
import * as $ from 'jquery';
import {CONFIRM_FILE_SAVE, LocalStorageService} from "../../services/localstorage.service";
import {TabStateService} from "../../services/tab-state.service";
import {UtilsService} from "../../services/utils.service";
import {AppearanceService} from "../../services/appearance.service";
import {ICONS} from "../../misc/messagebox/messagebox.component";
import {DiffsConfirmBoxComponent} from "./diffsconfirmbox/diffsconfirmbox.component";
import {DiffsComponent} from "./diffswindow/diffs.component";
import {FilePersistenceService} from "../../services/file-persistence.service";
import {ThemeService} from "../../services/theme.service";

const TABS_CONTENT = 'tabs-content-';
const TITLE_ID = 'tabs-title-';
const TITLE_TOOLTIP = 'tabs-title-tooltip-';
const TITLE_TEXT = 'tabs-title-text-';
const TITLE_MODIFICATION_ICON = 'tabs-title-modification-icon-';
const TITLE_CLOSE_ICON = 'tabs-title-close-icon-';
const TITLE_READ_ONLY_ICON = 'tabs-title-lock-icon-';
const TITLE_HISTORY_ICON = 'tabs-title-history-icon-';
const ATTR_IS_NEW_FILE = 'is-new-file';
const ID_SEQ_NR = 'id-seq-nr';
const RELATIVE_PATH = 'relative-path';
const IS_CHANGED = 'is-changed';
const TRUE = true.toString();

@Component({standalone: false, 
  selector: '.app-storage-files-editor',
  templateUrl: './storage-files-editor.component.html',
  styleUrls: ['./storage-files-editor.component.css'],
})
export class StorageFilesEditorComponent implements AfterViewInit {
  @ViewChild('tabs') tabs: jqxTabsComponent;
  @ViewChild('diffsConfirmBox') diffsConfirmBox: DiffsConfirmBoxComponent;
  @ViewChild('diffsWindow') diffsWindow: DiffsComponent;

  idSeqNr = 0;
  hasReadPermission = false;
  hasWritePermission = false;
  fontSize: string;
  firstTimeLoad: boolean = true;
  saveTabs2LocalStorageEnabled: boolean = false;

  constructor(private http: HttpRequestService, private globalComponentsService: GlobalComponentsService, private messageService: MessageService, private tabStateService: TabStateService) {
    this.messageService.getMessage().subscribe(message => {
      this.handleMessages(message);
    });
  }

  static obj2Array(obj: any) {
    let result = [];
    for (let key in obj) {
      result.push(key + '="' + obj[key] + '"');
    }
    return result.join(' ');
  }

  handleMessages(message) {
    switch (message.type) {
      case MESSAGE_TYPE.AUTH_CHANGED: {
        this.updateTabsPermissions(message.data);
        return;
      }

      case MESSAGE_TYPE.LOAD_FILE_FROM_STORAGE: {
        this.loadFileFromStorage(message.data).then(
          () => {
            this.saveTabs2LocalStorage();
          }
        );
        return;
      }

      case MESSAGE_TYPE.CONTENT_AREA_RESIZED: {
        this.resizeAce();
        return;
      }

      case MESSAGE_TYPE.CLOSE_DELETED_TABS: {
        this.closeDeletedTabs(message.data);
        return;
      }

      case MESSAGE_TYPE.SAVE_FILE_TO_STORAGE: {
        this.saveFileToStorage(message.data);
        return;
      }

      case MESSAGE_TYPE.CLOSE_ALL_TABS: {
        this.closeAllTabs();
        return;
      }

      case MESSAGE_TYPE.OPEN_NEW_TAB: {
        this.createNewFile(message.data);
        this.saveTabs2LocalStorage();
        return;
      }

      case MESSAGE_TYPE.ITEM_MOVED: {
        this.itemMoved(message.data);
        this.saveTabs2LocalStorage();
        return;
      }

      case MESSAGE_TYPE.UPDATE_UI: {
        this.updateUI();
        return;
      }

      case MESSAGE_TYPE.OPEN_VERSION_HISTORY_ACTIVE: {
        const tabNr = this.tabs.val();
        if (tabNr >= 0) {
          const relativePath = this.resolveTabAttr(tabNr, RELATIVE_PATH);
          this.messageService.sendMessage(MESSAGE_TYPE.OPEN_VERSION_HISTORY, relativePath);
        }
        return;
      }

      case MESSAGE_TYPE.FILES_TREE_RELOADED: {
        this.filesTreeReloaded();
        return;
      }

      case MESSAGE_TYPE.NEXT_TAB: {
        this.switchTab(1);
        return;
      }

      case MESSAGE_TYPE.PREV_TAB: {
        this.switchTab(-1);
        return;
      }

      case MESSAGE_TYPE.PRETTIFY_FILE: {
        this.prettifyFile();
        return;
      }

      case MESSAGE_TYPE.TIMER: {
        this.onTimer(message.data);
        return;
      }

      case MESSAGE_TYPE.SET_TAB_CONTENT: {
        const tabInfo = this.resolveTabInfoByRelativePath(message.data.relativePath);
        if (tabInfo !== undefined) {
          this.setTabContent(tabInfo.idSeqNr, message.data.content);
        }
        return;
      }
    }
  }

  prettifyFile() {
    if (!this.hasWritePermission) {
      return;
    }

    const tabNr = this.tabs.val();
    if (tabNr < 0) {
      return;
    }

    const idSeqNr = this.resolveTabAttr(tabNr, ID_SEQ_NR);
    const editor = ace.edit(TABS_CONTENT + idSeqNr);
    const cursorPos = editor.getCursorPosition();

    const tabContentBefore = editor.getValue();
    const opts = {"indent_with_tabs": true};
    const tabContentAfter = jsBeautify(tabContentBefore, opts);

    if (tabContentBefore === tabContentAfter) {
      this.globalComponentsService.messageBox.openSimple(ICONS.INFO, 'This file is already prettified');
      return;
    }

    editor.setValue(tabContentAfter);
    editor.gotoLine(cursorPos.row + 1, cursorPos.column);
  }

  filesTreeReloaded() {
    if (!this.firstTimeLoad) {
      return;
    }

    this.firstTimeLoad = false;
    // loading tabs from local storage
    this.loadTabsFromLocalStorage();

  }

  onTimer(timerCounter: number) {
    if (timerCounter % 2 === 0) {
      this.saveTabs2LocalStorage();
    }
  }

  loadUISettings() {
    const appearanceData = AppearanceService.load();
    this.fontSize = appearanceData['font-size'];
  }

  updateUI() {
    this.loadUISettings();
    const theme = this.getAceTheme();
    for (let index = 0; index < this.tabs.length(); index++) {
      const id = this.resolveTabAttr(index, 'id');
      ace.edit(id).setOptions({
        fontSize: this.fontSize + 'pt',
        theme: theme
      });
    }
  }

  isTabChanged(idSeqNr: string | number) {
    return $('#' + TITLE_ID + idSeqNr).attr(IS_CHANGED) === TRUE;
  }

  setTabChanged(idSeqNr: string | number, isChanged: boolean) {
    $('#' + TITLE_ID + idSeqNr).attr(IS_CHANGED, isChanged);

    // sending message to tree
    this.messageService.sendMessage(MESSAGE_TYPE.TAB_CONTENT_CHANGED, {
        isChanged: isChanged,
        relativePath: this.getTabContentAttr(idSeqNr, RELATIVE_PATH),
        getFileContent: () => {
          return this.getTabContent(idSeqNr + '')
        }
      }
    );
  }

  isNewFile(idSeqNr: string | number) {
    return $('#' + TITLE_ID + idSeqNr).attr(ATTR_IS_NEW_FILE) === TRUE;
  }

  setNewFile(idSeqNr: string | number, isNewFile: boolean) {
    $('#' + TITLE_ID + idSeqNr).attr(ATTR_IS_NEW_FILE, isNewFile);

    // sending message to tree
    this.messageService.sendMessage(MESSAGE_TYPE.TAB_CONTENT_CHANGED, {
        isNewFile: isNewFile,
        relativePath: this.getTabContentAttr(idSeqNr, RELATIVE_PATH),
        getFileContent: () => {
          return this.getTabContent(idSeqNr + '')
        }
      }
    );
  }

  setTabContent(idSeqNr: string | number, content: string) {
    ace.edit(TABS_CONTENT + idSeqNr).setValue(content, -1);
  }

  getTabContent(idSeqNr: string) {
    return ace.edit(TABS_CONTENT + idSeqNr).getValue();
  }

  getTooltipText(idSeqNr: string | number) {
    return $('#' + TITLE_TOOLTIP + idSeqNr).text();
  }

  setTooltipText(idSeqNr: string | number, text: string) {
    return $('#' + TITLE_TOOLTIP + idSeqNr).text(text);
  }

  getTitleText(idSeqNr: string | number) {
    return $('#' + TITLE_TEXT + idSeqNr).text();
  }

  setTitleText(idSeqNr: string | number, text: string) {
    return $('#' + TITLE_TEXT + idSeqNr).text(text);
  }

  getCurrentTabInfo() {
    const tabNr = this.tabs.val();
    if (tabNr < 0) {
      return undefined;
    }

    const data: any = {
      relativePath: this.resolveTabAttr(tabNr, RELATIVE_PATH)
    };

    const idSeqNr = this.resolveTabAttr(tabNr, ID_SEQ_NR);

    if (this.isTabChanged(idSeqNr)) {
      data.fileContent = this.getTabContent(idSeqNr);
    }

    return data;
  }

  fileMoved(data: any) {
    const tabInfo = this.resolveTabInfoByRelativePath(data.oldRelativePath);
    if (tabInfo === undefined) {
      return;
    }

    this.setTabTitleAttr(tabInfo.index, RELATIVE_PATH, data.newRelativePath);
    this.setTabContentAttr(tabInfo.idSeqNr, RELATIVE_PATH, data.newRelativePath);
    this.setTitleText(tabInfo.idSeqNr, data.newLabel);
    this.setTooltipText(tabInfo.idSeqNr, data.newRelativePath);
  }

  dirMoved(data: any) {
    // iterating over opened tabs
    const oldRelativePath = data.oldRelativePath;

    for (let index = 0; index < this.tabs.length(); index++) {
      let tabRelativePath = this.resolveTabAttr(index, RELATIVE_PATH);
      let idSeqNr = this.resolveTabAttr(index, ID_SEQ_NR);

      if (UtilsService.pathIndexOf(tabRelativePath, oldRelativePath) !== 0) {
        continue;
      }

      // updating tab
      const relativePath = data.newRelativePath + tabRelativePath.substr(oldRelativePath.length);
      this.setTabTitleAttr(index, RELATIVE_PATH, relativePath);
      this.setTabContentAttr(idSeqNr, RELATIVE_PATH, relativePath);
      this.setTooltipText(idSeqNr, relativePath);
    }
  }

  itemMoved(data) {
    if (data.isDir === true) {
      this.dirMoved(data);
    } else {
      this.fileMoved(data);
    }
  }

  createNewFile(data) {
    const newFile = this.createNewFileInner(data);
    this.changeFileStatus(newFile.idSeqNr, true);
    this.setNewFile(newFile.idSeqNr, true);

    this.messageService.sendMessage(MESSAGE_TYPE.TAB_CONTENT_CHANGED, {
      isChanged: true,
      relativePath: this.getTabContentAttr(newFile.idSeqNr, RELATIVE_PATH),
      getFileContent: () => {
        return this.getTabContent(newFile.idSeqNr + '')
      }
    });
  }

  closeAllTabs() {
    let promise: any = Promise.resolve();

    for (let tabNr = this.tabs.length() - 1; tabNr >= 0; tabNr--) {
      const idSeqNr = this.resolveTabAttr(tabNr, ID_SEQ_NR);
      promise = promise.then(() => this.closeTabInner(idSeqNr));
    }

    promise.then(
      () => {
        this.saveTabs2LocalStorage();
      });
  }

  changeFileStatus(idSeqNr: any, isChanged: boolean) {
    // is already updated ?
    if (this.isTabChanged(idSeqNr) === isChanged) {
      return;
    }

    $('#' + TITLE_MODIFICATION_ICON + idSeqNr).css('display', isChanged ? 'inline-block' : 'none');
    this.setTabChanged(idSeqNr, isChanged);
  }

  saveFileToStorage(relativePath: string) {
    if (!this.hasWritePermission) {
      return;
    }

    if (relativePath === undefined) {
      const tabNr = this.tabs.val();
      if (tabNr < 0) {
        return;
      }

      relativePath = this.resolveTabAttr(tabNr, RELATIVE_PATH);
    }

    if (LocalStorageService.loadRaw(CONFIRM_FILE_SAVE) === false.toString()) {
      this.saveFileToStorageInner(relativePath);
      return;
    }

    // confirming...
    const opts = {
      title: 'Confirm save',
      label: 'Please note you can test your changes without saving the file. If you save this file it will immediately affect all REST requests related to the file. Are you sure you want to save ?',
      checkBoxText: 'Don\'t show it again',
      height: 135,
      callback: (callbackData: any) => {
        LocalStorageService.storeRaw(CONFIRM_FILE_SAVE, !callbackData.checkBoxVal);
        if (callbackData.isConfirmed === true) {
          this.saveFileToStorageInner(relativePath);
        }
      },
    };

    this.globalComponentsService.confirmBox.open(opts);
  }

  openDiffsWindow(content: any, tabInfo: any) {
    this.diffsWindow.showDiffs({
      left: this.getTabContent(tabInfo.idSeqNr),
      right: content.body[DI_CONSTANTS.FILE_BODY],

      onApply: (leftUpdated: string) => {
        // updating file load time
        this.setTabContentAttr(tabInfo.idSeqNr, DI_CONSTANTS.FILE_LOAD_TIME, content.body[DI_CONSTANTS.FILE_LOAD_TIME]);
        // updating tab content
        this.setTabContent(tabInfo.idSeqNr, leftUpdated);
      },

      onApplyAndSave: (leftUpdated: string) => {
        // updating file load time
        this.setTabContentAttr(tabInfo.idSeqNr, DI_CONSTANTS.FILE_LOAD_TIME, content.body[DI_CONSTANTS.FILE_LOAD_TIME]);
        // updating tab content
        this.setTabContent(tabInfo.idSeqNr, leftUpdated);
        // resaving
        this.saveFileToStorageInner(tabInfo.relativePath);
      }
    });
  }

  saveFileToStorageInnerInner(content: any, tabInfo: any) {
    // checking content. if it contains file-body, it means save was rejected because because of file was updated on server and here is an updated file content
    if (content.body[DI_CONSTANTS.FILE_BODY] !== undefined) {
      // opening diffs confirm dialog
      this.diffsConfirmBox.open(
        // ON OVERRIDE goes here
        () => {
          // removing file load time. when save request will be sent to the server it will override file because FILE_LOAD_TIME will not be provided
          this.setTabContentAttr(tabInfo.idSeqNr, DI_CONSTANTS.FILE_LOAD_TIME, null);
          // overriding file
          this.saveFileToStorageInner(tabInfo.relativePath);
        },
        // ON DIFF goes here
        () => {
          // showing diffs dialog
          this.openDiffsWindow(content, tabInfo);
        });

      return;
    }

    // file was saved successfully
    // marking this file as [unchanged]
    this.changeFileStatus(tabInfo.idSeqNr, false);

    // this is not already a new file
    this.setNewFile(tabInfo.idSeqNr, false);

    // updating file load time
    this.setTabContentAttr(tabInfo.idSeqNr, DI_CONSTANTS.FILE_LOAD_TIME, content.body[DI_CONSTANTS.FILE_LOAD_TIME]);

    // updating local storage
    this.saveTabs2LocalStorage();
  }

  saveFileToStorageInner(relativePath: string) {
    const tabInfo = this.resolveTabInfoByRelativePath(relativePath);
    const content = this.getTabContent(tabInfo.idSeqNr);

    this.globalComponentsService.loader.open();

    const data = {
      relativePath: relativePath,
      content: content
    };

    // file load time
    data[DI_CONSTANTS.FILE_LOAD_TIME] = this.getTabContentAttr(tabInfo.idSeqNr, DI_CONSTANTS.FILE_LOAD_TIME);

    this.http.post(data, REST_URLS.STORAGE.URLS.SAVE_FILE_TO_STORAGE, 'json').subscribe(
      (content: any) => {
        this.globalComponentsService.loader.close();
        this.messageService.sendMessage(MESSAGE_TYPE.FILE_SAVED, relativePath);
        this.saveFileToStorageInnerInner(content, tabInfo);
      },
      (err) => {
        this.globalComponentsService.loader.close();
        this.globalComponentsService.messageBox.openSimple(ICONS.ERROR, err.statusText);
        console.log(err);
      }
    );
  }

  closeDeletedTabs4Dir(relativePath: string) {
    // adding slash to the end
    relativePath = relativePath + UtilsService.SERVER_INFO.SLASH;

    const tabsLength = this.tabs.length();
    for (let index = tabsLength - 1; index >= 0; index--) {
      let tabsRelativePath = this.resolveTabAttr(index, RELATIVE_PATH);

      if (UtilsService.pathIndexOf(tabsRelativePath, relativePath) === 0) {
        const idSeqNr = this.resolveTabAttr(index, ID_SEQ_NR);
        this.closeTabInnerInner(idSeqNr);
      }
    }
  }

  closeDeletedTabs4File(relativePath: string) {
    for (let index = 0; index < this.tabs.length(); index++) {
      let tabsRelativePath = this.resolveTabAttr(index, RELATIVE_PATH);
      if (UtilsService.isPathEqual(tabsRelativePath, relativePath)) {
        const idSeqNr = this.resolveTabAttr(index, ID_SEQ_NR);
        this.closeTabInnerInner(idSeqNr);
        return;
      }
    }
  }

  closeDeletedTabs(data: any) {
    if (data.isDir === true) {
      this.closeDeletedTabs4Dir(data.relativePath);
    } else {
      this.closeDeletedTabs4File(data.relativePath);
    }

    this.saveTabs2LocalStorage();
  }

  getAceTheme() {
    const isDark = ThemeService.get() === 'dark';
    return isDark ? 'ace/theme/tomorrow_night' : 'ace/theme/xcode';
  }

  writePermissionChanged() {
    for (let index = 0; index < this.tabs.length(); index++) {
      const id = this.resolveTabAttr(index, 'id');
      let idSeqNr = this.resolveTabAttr(index, ID_SEQ_NR);

      // updating ace editor
      ace.edit(id).setReadOnly(!this.hasWritePermission);
      ace.edit(id).setTheme(this.getAceTheme());

      // read only icon
      $('#' + TITLE_READ_ONLY_ICON + idSeqNr).css('display', this.hasWritePermission ? 'none' : 'inline-block');
    }
  }

  updateTabsPermissions(data: any) {
    if (data.hasWritePermission !== this.hasWritePermission) {
      this.hasWritePermission = data.hasWritePermission;
      this.writePermissionChanged();
    }

    if (data.hasReadPermission !== this.hasReadPermission) {
      this.hasReadPermission = data.hasReadPermission;
    }
  }

  resizeAce() {
    setTimeout(() => {
      // iterating over tabs
      for (let index = 0; index < this.tabs.length(); index++) {
        const id = this.resolveTabAttr(index, 'id');
        ace.edit(id).resize();
      }
    }, 200);
  }

  resolveTabAttr(tabNr: number, attrName: string) {
    return this.tabs.getContentAt(tabNr).firstElementChild.getAttribute(attrName);
  }

  private setTabContentAttr(idSeqNr: string, key: string, value: string) {
    $('#' + TABS_CONTENT + idSeqNr).attr(key, value);
  }

  private getTabContentAttr(idSeqNr: string | number, key: string) {
    return $('#' + TABS_CONTENT + idSeqNr).attr(key);
  }

  setTabTitleAttr(tabNr: number, attrName: string, attrValue: string) {
    this.tabs.getContentAt(tabNr).firstElementChild.setAttribute(attrName, attrValue);
  }

  resolveTabInfoByRelativePath(relativePath: string): any {
    for (let index = 0; index < this.tabs.length(); index++) {
      const path = this.resolveTabAttr(index, RELATIVE_PATH);
      if (UtilsService.isPathEqual(path, relativePath)) {
        return {
          id: this.resolveTabAttr(index, 'id'),
          index: index,
          relativePath: path,
          idSeqNr: this.resolveTabAttr(index, ID_SEQ_NR)
        };
      }
    }
  }

  resolveTabByRelativePath(relativePath: string): number {
    const tabInfo = this.resolveTabInfoByRelativePath(relativePath);
    return tabInfo === undefined ? -1 : tabInfo.index;
  }

  gotoToLineIfNeeded(data: any, idSeqNr: number) {
    if (data.lineNumber === undefined) {
      return;
    }

    const editor = ace.edit(TABS_CONTENT + idSeqNr);
    editor.gotoLine(data.lineNumber, 0);
  }

  loadFileFromStorage(data: any) {
    data.label = UtilsService.resolveFileName(data.relativePath);

    return new Promise<void>((resolve, reject) => {
      // is tab already opened ?
      const tabInfo = this.resolveTabInfoByRelativePath(data.relativePath);
      if (tabInfo !== undefined && tabInfo.index >= 0) {
        if (data.forceReload) {
          // reload content from disk into the existing open tab
          this.globalComponentsService.loader.open();
          this.http.post({relativePath: data.relativePath}, REST_URLS.STORAGE.URLS.LOAD_FILE_FROM_STORAGE, 'json').subscribe(
            (content: any) => {
              const contentAsJson = content.body;
              this.setTabContentAttr(tabInfo.idSeqNr, DI_CONSTANTS.FILE_LOAD_TIME, contentAsJson[DI_CONSTANTS.FILE_LOAD_TIME]);
              this.setTabContent(tabInfo.idSeqNr, contentAsJson[DI_CONSTANTS.FILE_BODY]);
              this.changeFileStatus(tabInfo.idSeqNr, false);
              this.tabs.val(tabInfo.index + '');
              this.globalComponentsService.loader.close();
              resolve(tabInfo.idSeqNr);
            },
            (err) => {
              this.globalComponentsService.loader.close();
              this.globalComponentsService.messageBox.openSimple(ICONS.ERROR, err.statusText);
              reject();
            }
          );
          return;
        }
        // making this tab active
        this.tabs.val(tabInfo.index + '');
        this.gotoToLineIfNeeded(data, tabInfo.idSeqNr);
        return;
      }

      this.globalComponentsService.loader.open();

      // loading file content by relativePath
      this.http.post({relativePath: data.relativePath}, REST_URLS.STORAGE.URLS.LOAD_FILE_FROM_STORAGE, 'json').subscribe(
        (content: any) => {
          const contentAsJson = content.body;
          data.body = contentAsJson[DI_CONSTANTS.FILE_BODY];
          const newFile = this.createNewFileInner(data);
          this.setTabContentAttr(newFile.idSeqNr, DI_CONSTANTS.FILE_LOAD_TIME, contentAsJson[DI_CONSTANTS.FILE_LOAD_TIME]);
          this.gotoToLineIfNeeded(data, newFile.idSeqNr);
          this.globalComponentsService.loader.close();
          resolve(data.idSeqNr);
        },
        (err) => {
          this.globalComponentsService.loader.close();
          this.globalComponentsService.messageBox.openSimple(ICONS.ERROR, err.statusText);
          console.log(err);
          reject();
        }
      );
    });
  }

  ngAfterViewInit(): void {
    this.loadUISettings();
    this.tabs.scrollPosition('both');
    this.tabs.removeFirst();
    ace.config.set('basePath', 'nexl/site/ace');
    this.globalComponentsService.storageFilesEditorComponent = this;
  }

  makeTitle(data: any) {
    const modified = `<span style="color:red;display: none;" id="${TITLE_MODIFICATION_ICON}${data.idSeqNr}">*&nbsp;</span>`;
    const theTitle = `<span style="position:relative; top: -2px;" id="${TITLE_TEXT}${data.idSeqNr}">${data.label}</span>`;
    const readOnlyIconDisplay = this.hasWritePermission ? 'none' : 'inline-block';
    const readOnlyIcon = `<img style="position:relative; top: 1px; margin-right: 3px;display:${readOnlyIconDisplay}" src="./nexl/site/icons/lock.png" id="${TITLE_READ_ONLY_ICON}${data.idSeqNr}"/>`;
    const historyIcon = `<span style="position:relative;top:-1px;left:3px;cursor:pointer;font-size:13px;opacity:0.8;user-select:none;" id="${TITLE_HISTORY_ICON}${data.idSeqNr}" title="Version history (Versions menu)">⟳</span>`;
    const closeIcon = `<img style="position:relative; top: 2px; left: 4px;" src="./nexl/site/icons/close.png" id="${TITLE_CLOSE_ICON}${data.idSeqNr}"/>`;
    const attrs = {
      id: `${TITLE_ID}${data.idSeqNr}`
    };
    attrs[ID_SEQ_NR] = data.idSeqNr;
    return '<span ' + StorageFilesEditorComponent.obj2Array(attrs) + '>' + modified + readOnlyIcon + theTitle + historyIcon + closeIcon + '</span>';
  }

  makeBody(data: any) {
    const attrs = {
      id: `${TABS_CONTENT}${data.idSeqNr}`
    };

    attrs[ID_SEQ_NR] = data.idSeqNr;
    attrs[RELATIVE_PATH] = data.relativePath;

    return '<div ' + StorageFilesEditorComponent.obj2Array(attrs) + '>' + data.body + '</div>';
  }

  closeTabInnerInner(idSeqNr: number) {
    const relativePath = this.getTabContentAttr(idSeqNr, RELATIVE_PATH);

    // destroying tooltip
    jqwidgets.createInstance($('#' + TITLE_ID + idSeqNr), 'jqxTooltip').destroy();
    // destroying ace
    ace.edit(TABS_CONTENT + idSeqNr).destroy();
    // removing tab
    this.tabs.removeAt(this.resolveTabByRelativePath(relativePath));

    // notifying
    this.messageService.sendMessage(MESSAGE_TYPE.TAB_CLOSED, relativePath);
  }

  closeTab(event: any) {
    const idSeqNr = event.target.parentElement.getAttribute(ID_SEQ_NR);
    this.closeTabInner(idSeqNr).then(
      () => {
        this.saveTabs2LocalStorage();
      }
    );
  }

  closeTabInner(idSeqNr: number) {
    return new Promise<void>((resolve, reject) => {
      const relativePath = this.getTabContentAttr(idSeqNr, RELATIVE_PATH);

      if (!this.isTabChanged(idSeqNr)) {
        this.closeTabInnerInner(idSeqNr);
        resolve();
        return;
      }

      const opts = {
        label: 'The [' + relativePath + '] file contains unsaved data. Are you sure you want to close it and lose all changes ?',
        title: 'File close confirmation',
        height: 135,
        callback: (callbackData: any) => {
          if (callbackData.isConfirmed === true) {
            const tabInfo = this.resolveTabInfoByRelativePath(relativePath);
            this.changeFileStatus(tabInfo.idSeqNr, false);
            this.closeTabInnerInner(idSeqNr);
          }

          resolve();
        }
      };

      this.globalComponentsService.confirmBox.open(opts);
    });
  }

  bindTitle(data: any) {
    // binding close action
    $(`#${TITLE_CLOSE_ICON}${data.idSeqNr}`).click((event) => {
      this.closeTab(event);
    });

    // binding history icon
    $(`#${TITLE_HISTORY_ICON}${data.idSeqNr}`).click(() => {
      const relativePath = this.getTabContentAttr(data.idSeqNr, RELATIVE_PATH);
      this.messageService.sendMessage(MESSAGE_TYPE.OPEN_VERSION_HISTORY, relativePath);
    });

    // binding tooltip
    jqwidgets.createInstance($(`#${TITLE_ID}${data.idSeqNr}`), 'jqxTooltip', {
      content: `<div style="height: 8px;"></div>Path : [<span style="cursor: pointer; text-decoration: underline" id="${TITLE_TOOLTIP}${data.idSeqNr}">${data.relativePath}</span>]`,
      position: 'mouse',
      closeOnClick: false,
      autoHide: false,
      autoHideDelay: 99999,
      animationShowDelay: 400,
      showDelay: 600,
      trigger: 'hover',
      height: '40px'
    });

    // binding click on tool tip
    $(`#${TITLE_TOOLTIP}${data.idSeqNr}`).click(
      () => {
        this.messageService.sendMessage(MESSAGE_TYPE.EXPAND_ITEM_IN_TREE, this.getTooltipText(data.idSeqNr));
      });
  }

  bindBody(data: any) {
    const aceEditor = ace.edit(`${TABS_CONTENT}${data.idSeqNr}`);

    aceEditor.setOptions({
      fontSize: this.fontSize + 'pt',
      autoScrollEditorIntoView: true,
      theme: this.getAceTheme(),
      mode: 'ace/mode/javascript',
      readOnly: !this.hasWritePermission
    });

    aceEditor.$blockScrolling = Infinity;
    aceEditor.resize();

    aceEditor.on("change", (event) => {
      this.changeFileStatus(data.idSeqNr, true);
    });
  }

  createNewFileInner(data: any) {
    this.idSeqNr++;
    data.idSeqNr = this.idSeqNr;

    const title = this.makeTitle(data);
    const body = this.makeBody(data);
    this.tabs.addLast(title, body);
    this.sendTabsCountMsg();

    this.bindTitle(data);
    this.bindBody(data);

    return data;
  }

  onTabSelect(event: any) {
    const idSeqNr = this.resolveTabAttr(event.args.item, ID_SEQ_NR);
    ace.edit(TABS_CONTENT + idSeqNr).focus();

    const relativePath = this.getTabContentAttr(idSeqNr, RELATIVE_PATH);
    this.messageService.sendMessage(MESSAGE_TYPE.TAB_SELECTED, relativePath);

    this.saveTabs2LocalStorage();
  }

  sendTabsCountMsg() {
    this.messageService.sendMessage(MESSAGE_TYPE.TABS_COUNT_CHANGED, this.tabs.length());
  }

  switchTab(direction: number) {
    const count = this.tabs.length();
    if (count <= 1) {
      return;
    }
    const current = parseInt(this.tabs.val() as any, 10);
    const next = (current + direction + count) % count;
    this.tabs.val(next + '');
  }

  getAllTabsInfo(): any[] {
    const activeIndex = parseInt(this.tabs.val() as any, 10);
    const result = [];
    for (let index = 0; index < this.tabs.length(); index++) {
      const idSeqNr = this.resolveTabAttr(index, ID_SEQ_NR);
      result.push({
        index: index,
        relativePath: this.resolveTabAttr(index, RELATIVE_PATH),
        label: this.getTitleText(idSeqNr),
        isChanged: this.isTabChanged(idSeqNr),
        isActive: index === activeIndex
      });
    }
    return result;
  }

  saveTabs2LocalStorage() {
    if (!this.saveTabs2LocalStorageEnabled) {
      return;
    }

    const tabs2Save = [];

    for (let index = 0; index < this.tabs.length(); index++) {
      const tab: any = {};
      const tabRelativePath = this.resolveTabAttr(index, RELATIVE_PATH);
      const idSeqNr = this.resolveTabAttr(index, ID_SEQ_NR);

      tab[RELATIVE_PATH] = tabRelativePath;
      tab[ATTR_IS_NEW_FILE] = this.isNewFile(idSeqNr);
      tab[IS_CHANGED] = this.isTabChanged(idSeqNr);
      if (tab[IS_CHANGED] && !tab[ATTR_IS_NEW_FILE]) {
        tab[DI_CONSTANTS.FILE_LOAD_TIME] = this.getTabContentAttr(idSeqNr, DI_CONSTANTS.FILE_LOAD_TIME);
      }
      if (tab[IS_CHANGED]) {
        tab[TABS_CONTENT] = this.getTabContent(idSeqNr);
      }
      if (this.tabs.val().toString() === index.toString()) {
        tab['active'] = true;
      }
      tabs2Save.push(tab);
    }

    this.tabStateService.save(tabs2Save);
  }

  loadTabsFromLocalStorage() {
    let loadedTabs = this.tabStateService.load();
    let activeTab;
    const promise = loadedTabs.reduce(
      (currentPromise, item, index) => {
        return currentPromise.then(
          () => {
            if (item['active'] === true) {
              activeTab = index;
            }

            if (item[ATTR_IS_NEW_FILE]) {
              this.createNewFile({
                relativePath: item[RELATIVE_PATH],
                label: UtilsService.resolveFileName(item[RELATIVE_PATH]),
                body: item[TABS_CONTENT]
              });
              this.messageService.sendMessage(MESSAGE_TYPE.CREATE_NEW_FILE_IN_TREE, item[RELATIVE_PATH]);
              return Promise.resolve();
            }

            if (item[IS_CHANGED]) {
              const newFile = this.createNewFileInner({
                relativePath: item[RELATIVE_PATH],
                label: UtilsService.resolveFileName(item[RELATIVE_PATH]),
                body: item[TABS_CONTENT]
              });
              this.changeFileStatus(newFile.idSeqNr, true);
              this.setTabContentAttr(newFile.idSeqNr, DI_CONSTANTS.FILE_LOAD_TIME, item[DI_CONSTANTS.FILE_LOAD_TIME]);
              return Promise.resolve();
            }

            return this.loadFileFromStorage({
              relativePath: item[RELATIVE_PATH]
            });
          });
      }, Promise.resolve());

    promise.then(
      _ => {
        if (activeTab !== undefined) {
          this.tabs.val(activeTab);
        }
        this.saveTabs2LocalStorageEnabled = true;
      }
    ).catch(_ => {
      this.saveTabs2LocalStorageEnabled = true;
    });
  }
}
