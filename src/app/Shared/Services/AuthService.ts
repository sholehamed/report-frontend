import { HttpClient } from "@angular/common/http";
import { Observable } from "rxjs/internal/Observable";
import { Injectable } from "@angular/core";
import { Router } from "@angular/router";
import { DialogService, DynamicDialogRef } from 'primeng/dynamicdialog';
import { AuthToken } from "./AuthToken";
import { MenuItem } from "primeng/api";
import { environment } from "../../../environments/environment";
import { Token } from "../../Services/api-client";
import { mockIdentityEnabled } from "../../../environments/mock-identity";
import { localIdentityEnabled } from "../../../environments/local-identity";
import { isLocalIdentityToken } from "./local-identity.interceptor";
import { demoTokenPrefix, demoUserFromToken } from "./mock-identity.data";




@Injectable({
    providedIn: 'root' // این باعث می‌شود که AuthService به صورت خودکار در کل برنامه استفاده شود
})
export class AuthService {
    public static RequestCount = 0;
    
    APIUrl: string = "";

    constructor(private http: HttpClient, private Router: Router) {
        this.APIUrl = environment.apiUrl;
    }
    CheckPagePermission(Menu: string): Observable<boolean> {
        
        let Data = { menu: Menu }
        return this.http.post<boolean>(
            this.APIUrl + `/Identity/RoleAccess/CheckPagePermission`, Data, { responseType: "json" }
        );
    }
    SetToken(AuthToken: Token, ChangeRoute: boolean = true): void {
        sessionStorage.setItem("UserRole", AuthToken.userRole?.toString()??'');
        sessionStorage.setItem("Token", AuthToken.key!);
        sessionStorage.setItem("firstName", AuthToken.firstName!);
        sessionStorage.setItem("lastName", AuthToken.lastName!);
        if (ChangeRoute) {
            this.Router.navigate([''])
        }

    }
    SetUserRole(UserRole: number): void {

        if (UserRole > 0) {
            sessionStorage.setItem("UserRole", UserRole.toString());
        }

    }
    GetUserRole(): number {

        try {
            let UserRole = sessionStorage.getItem("UserRole")?.toString();
            return parseInt(UserRole!);
        } catch (error) {
            return 0;
        }

    }
    GetFullname(): any {
        let Fullname = sessionStorage.getItem("Fullname");
        return Fullname;
    }
    LogOut() {
        if (localIdentityEnabled) {
            const token = sessionStorage.getItem("Token");
            if (isLocalIdentityToken(token)) {
                // In the local mode revoke the host session too; never invoke
                // the standard refresh interceptor during logout.
                void fetch(environment.devUrl + '/Report/LocalIdentity/Logout', {
                    method:'POST', headers:{Authorization:'Bearer '+token,UserRole:'101'}, keepalive:true
                }).catch(()=>{});
            }
        }
        sessionStorage.clear();
        this.CloseAllModals();
        this.Router.navigate(['']);
        this.OpenLoginPage();
    }
    GetToken(Username: string, Password: string): Observable<AuthToken> {
        let Login = { username: Username, password: Password }
        return this.http.post<AuthToken>(
            this.APIUrl + `/Identity/User/Login`, Login, { responseType: "json" }
        );
    }
    MenuBindUserMenu(): Observable<MenuItem[]> {

        return this.http.get<MenuItem[]>(
            this.APIUrl + `/Identity/Menu/MenuBindUserMenu`, { responseType: "json", params: { SubPath: environment.SubPath } }
        );
    }

    RefreshTokenToken(): Observable<Token> {
        
        return this.http.get<Token>(
            this.APIUrl + `/Identity/User/RefreshToken`, { responseType: "json" }
        );
    }

    OpenLoginPage() {
        this.Router.navigate(['/auth/login']);
    }
    OpenforbiddenPage() {
        this.Router.navigate(['/auth/forbidden']);
    }
    GetAccessToken() {
        const token = sessionStorage.getItem("Token");
        if (localIdentityEnabled) return isLocalIdentityToken(token) ? token : null;
        if (mockIdentityEnabled) return demoUserFromToken(token) ? token : null;
        return token?.startsWith(demoTokenPrefix) ? null : token;
    }
    UserIsAthenticated(): boolean {
        let Token = sessionStorage.getItem("Token");
        if (localIdentityEnabled) return isLocalIdentityToken(Token);
        if (mockIdentityEnabled) return !!demoUserFromToken(Token);
        if (Token?.startsWith(demoTokenPrefix)) return false;
        if (Token == null || Token == '') {
            return false;
        } else {
            return true;
        }
    }

    CheckAccessToken(): void {
        if (!this.UserIsAthenticated()) {
            this.OpenLoginPage();
        }
    }
    CloseAllModals() {
        // this.DialogService.dialogComponentRefMap.forEach(dialog => {
        //   dialog.destroy();

        // });
    }
    GoToHomePage(): void {
        this.CloseAllModals();
        this.Router.navigate([''])
    }
}
