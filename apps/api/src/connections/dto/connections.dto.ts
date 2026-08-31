import { IsString, MinLength, MaxLength } from 'class-validator';

/** Body for connecting Claude with the user's own Anthropic API key. */
export class ConnectClaudeDto {
  @IsString()
  @MinLength(20, { message: 'API key looks too short.' })
  @MaxLength(300)
  apiKey!: string;
}
