import {NgModule} from "@angular/core";
import {HTTP_INTERCEPTORS, HttpClientModule} from "@angular/common/http";

import {jqxMenuComponent} from 'jqwidgets-scripts/jqwidgets-ts/angular_jqxmenu';
import {jqxNavigationBarComponent} from 'jqwidgets-scripts/jqwidgets-ts/angular_jqxnavigationbar';
import {jqxTreeComponent} from 'jqwidgets-scripts/jqwidgets-ts/angular_jqxtree';
import {jqxExpanderComponent} from 'jqwidgets-scripts/jqwidgets-ts/angular_jqxexpander';
import {jqxTabsComponent} from 'jqwidgets-scripts/jqwidgets-ts/angular_jqxtabs';
import {jqxSplitterComponent} from 'jqwidgets-scripts/jqwidgets-ts/angular_jqxsplitter';
import {jqxComboBoxComponent} from 'jqwidgets-scripts/jqwidgets-ts/angular_jqxcombobox';
import {jqxButtonComponent} from 'jqwidgets-scripts/jqwidgets-ts/angular_jqxbuttons';
import {jqxTooltipComponent} from 'jqwidgets-scripts/jqwidgets-ts/angular_jqxtooltip';
import {jqxWindowComponent} from 'jqwidgets-scripts/jqwidgets-ts/angular_jqxwindow';
import {jqxGridComponent} from 'jqwidgets-scripts/jqwidgets-ts/angular_jqxgrid';
import {jqxRibbonComponent} from 'jqwidgets-scripts/jqwidgets-ts/angular_jqxribbon';
import {jqxLoaderComponent} from 'jqwidgets-scripts/jqwidgets-ts/angular_jqxloader';
import {jqxInputComponent} from 'jqwidgets-scripts/jqwidgets-ts/angular_jqxinput';
import {jqxDropDownListComponent} from 'jqwidgets-scripts/jqwidgets-ts/angular_jqxdropdownlist';
import {jqxNumberInputComponent} from 'jqwidgets-scripts/jqwidgets-ts/angular_jqxnumberinput';
import {jqxValidatorComponent} from 'jqwidgets-scripts/jqwidgets-ts/angular_jqxvalidator';
import {jqxCheckBoxComponent} from 'jqwidgets-scripts/jqwidgets-ts/angular_jqxcheckbox';
import {jqxPasswordInputComponent} from 'jqwidgets-scripts/jqwidgets-ts/angular_jqxpasswordinput';
import {jqxListBoxComponent} from 'jqwidgets-scripts/jqwidgets-ts/angular_jqxlistbox';


import {HeaderComponent} from './header/header.component';
import {NexlLogoComponent} from './header/nexl-logo/nexl-logo.component';
import {MainMenuComponent} from './header/main-menu/main-menu.component';
import {AuthMenuComponent} from './header/auth-menu/auth-menu.component';

import {ContentComponent} from './filemanager/content.component';

import {MainComponent} from "./main.component";
import {BrowserModule} from '@angular/platform-browser';
import {LoginComponent} from './authdialogs/login/login.component';
import {FormsModule} from "@angular/forms";
import {PermissionsComponent} from './settingsdialogs/permissions/permissions.component';
import {AdminsComponent} from './settingsdialogs/permissions/admins/admins.component';
import {AssignPermissionsComponent} from './settingsdialogs/permissions/assignpermissions/assignpermissions.component';
import {LoaderComponent} from './misc/loader/loader.component';
import {GlobalComponentsService} from "./services/global-components.service";
import {SettingsComponent} from './settingsdialogs/settings/settings.component';
import {HttpRequestService} from "./services/http.requests.service";
import {AuthService} from "./services/auth.service";
import {MessageService} from "./services/message.service";
import {FileActionsService} from "./services/file-actions.service";
import {FilePersistenceService} from "./services/file-persistence.service";
import {TabStateService} from "./services/tab-state.service";
import {AceWrapperService} from "./services/ace-wrapper.service";
import {RegisterComponent} from "./authdialogs/register/register.component";
import {ChangePasswordComponent} from "./authdialogs/changepassword/changepassword.component";
import {InputBoxComponent} from './misc/inputbox/inputbox.component';
import {ConfirmBoxComponent} from "./misc/confirmbox/confirmbox.component";
import {LocalStorageService} from "./services/localstorage.service";
import {AppearanceComponent} from "./settingsdialogs/appearance/appearance.component";
import {AuthHttpInterceptor} from "./services/auth.http.interceptor";
import {jqxPanelComponent} from "jqwidgets-scripts/jqwidgets-ts/angular_jqxpanel";
import {MessageBoxComponent} from "./misc/messagebox/messagebox.component";
import {jqxToggleButtonComponent} from "jqwidgets-scripts/jqwidgets-ts/angular_jqxtogglebutton";
import {AboutComponent} from "./misc/about/about.component";
import {FindFileComponent} from "./misc/findfile/findfile.component";
import {UsersComponent} from "./settingsdialogs/users/users.component";
import {StorageFilesEditorComponent} from "./filemanager/storage-files-editor/storage-files-editor.component";
import {DiffsConfirmBoxComponent} from "./filemanager/storage-files-editor/diffsconfirmbox/diffsconfirmbox.component";
import {DiffsComponent} from "./filemanager/storage-files-editor/diffswindow/diffs.component";
import {StorageExplorerComponent} from "./filemanager/storage-files-explorer/storage-files-explorer.component";
import {VersionHistoryComponent} from "./filemanager/version-history/version-history.component";
import {TabSwitcherComponent} from "./filemanager/tab-switcher/tab-switcher.component";
import {ArgsComponent} from "./filemanager/http-requests-buider-and-tester/args/args.component";
import {HttpRequestsBuilderAndTesterComponent} from "./filemanager/http-requests-buider-and-tester/http-requests-builder-and-tester.component";
import {FindInFilesComponent} from "./misc/findinfiles/findinfiles";
import {SearchResultsComponent} from "./misc/searchresults/searchresults";
import {WebhooksComponent} from "./settingsdialogs/webhooks/webhooks.component";
import {WebhookComponent} from "./misc/webhook/webhook.component";
import {QuickStartComponent} from "./settingsdialogs/quickstart/quickstart.component";
import {HttpRequestsComponent} from "./misc/httprequests/httprequests";


@NgModule({
  declarations: [
    HeaderComponent,
    NexlLogoComponent,
    MainMenuComponent,
    AuthMenuComponent,
    ChangePasswordComponent,
    StorageExplorerComponent,
    StorageFilesEditorComponent,
    HttpRequestsBuilderAndTesterComponent,
    HeaderComponent,
    ContentComponent,
    MainComponent,
    LoginComponent,
    PermissionsComponent,
    AdminsComponent,
    AssignPermissionsComponent,
    LoaderComponent,
    SettingsComponent,
    UsersComponent,
    WebhookComponent,
    WebhooksComponent,
    AppearanceComponent,
    QuickStartComponent,
    RegisterComponent,
    InputBoxComponent,
    MessageBoxComponent,
    DiffsConfirmBoxComponent,
    ConfirmBoxComponent,
    ArgsComponent,
    AboutComponent,
    FindFileComponent,
    FindInFilesComponent,
    SearchResultsComponent,
    DiffsComponent,
    HttpRequestsComponent,
    VersionHistoryComponent,
    TabSwitcherComponent
  ],

  imports: [
    HttpClientModule,
    BrowserModule,
    FormsModule,
    jqxMenuComponent,
    jqxNavigationBarComponent,
    jqxTreeComponent,
    jqxExpanderComponent,
    jqxTabsComponent,
    jqxSplitterComponent,
    jqxComboBoxComponent,
    jqxButtonComponent,
    jqxTooltipComponent,
    jqxWindowComponent,
    jqxGridComponent,
    jqxRibbonComponent,
    jqxLoaderComponent,
    jqxInputComponent,
    jqxDropDownListComponent,
    jqxNumberInputComponent,
    jqxValidatorComponent,
    jqxCheckBoxComponent,
    jqxPasswordInputComponent,
    jqxListBoxComponent,
    jqxPanelComponent,
    jqxToggleButtonComponent
  ],

  providers: [
    GlobalComponentsService,
    AuthService,
    HttpRequestService,
    MessageService,
    LocalStorageService,
    FileActionsService,
    FilePersistenceService,
    TabStateService,
    AceWrapperService,
    {
      provide: HTTP_INTERCEPTORS,
      useClass: AuthHttpInterceptor,
      multi: true
    }
  ],

  exports: [
    MainComponent
  ]
})
export class MainModule {

}
