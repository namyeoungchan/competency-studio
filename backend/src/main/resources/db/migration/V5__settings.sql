-- 화면에서 바꾸는 운영 설정 (예: DNS 호스팅 영역 ID). 비밀값은 여기 두지 않는다.
create table app_settings (
    setting_key varchar(60) primary key,
    setting_value varchar(500) not null,
    updated_at timestamp with time zone not null,
    updated_by varchar(80) not null
);
