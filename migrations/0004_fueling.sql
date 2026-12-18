CREATE TABLE fueling_weeks (
 user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
 monday TEXT NOT NULL CHECK(length(monday)=10),
 revision INTEGER NOT NULL,
 data TEXT NOT NULL CHECK(json_valid(data)),
 PRIMARY KEY(user_id, monday)
);
INSERT INTO schema_version VALUES (4);
