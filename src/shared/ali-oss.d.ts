declare module "ali-oss" {
  interface OssClientOptions {
    region: string;
    bucket: string;
    accessKeyId: string;
    accessKeySecret: string;
    stsToken: string;
    secure?: boolean;
  }

  interface PutOptions {
    headers?: Record<string, string>;
  }

  interface PutResult {
    url?: string;
  }

  export default class OSS {
    constructor(options: OssClientOptions);
    put(name: string, file: Blob | File, options?: PutOptions): Promise<PutResult>;
  }
}
