-- 저장한 Zone ID를 도메인별로 나눈다. 기본 도메인을 바꾸기 전(psicompass.com)에 찾은 값은 버린다.
delete from app_settings where setting_key = 'dns.hosted-zone-id';
