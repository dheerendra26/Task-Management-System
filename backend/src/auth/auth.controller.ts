import { Controller, Get, Post, Req, Res, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { type Request, type Response } from 'express';

import { AuthService } from './auth.service';
import { JwtAuthGuard } from './jwt-auth.guard';

type GoogleAuthUser = {
  googleId: string;
  email: string;
  name: string;
  avatar?: string;
};

type JwtAuthUser = {
  sub: string;
  email?: string;
  isGuest: boolean;
};

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Get('google')
  @UseGuards(AuthGuard('google'))
  googleLogin() {}

  @Get('google/callback')
  @UseGuards(AuthGuard('google'))
  async googleCallback(
    @Req() req: Request & { user: GoogleAuthUser },
    @Res() res: Response,
  ) {
    const result = await this.authService.googleLogin(req.user);

    res.redirect(
      `${process.env.FRONTEND_URL}/auth/callback?token=${result.accessToken}`,
    );
  }

  @Post('guest')
  async guestLogin() {
    return this.authService.guestLogin();
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  async getMe(@Req() req: Request & { user: JwtAuthUser }) {
    return this.authService.getMe(req.user.sub);
  }
}
